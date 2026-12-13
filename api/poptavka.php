<?php
/*
 * Příjem poptávek z formuláře na webu J.K.FOOD a jejich odeslání e-mailem přes SMTP.
 *
 * - Odpovídá JSONem (pro JavaScript na webu); bez JavaScriptu přesměruje zpět na web.
 * - Kontroluje pole, chrání proti spamu (skryté pole, čas vyplnění, limit na IP, povolené domény).
 * - Nastavení je v api/config.php (vzor: api/config.example.php).
 *
 * Požadavky: PHP 7.4+ (s rozšířením openssl), SMTP účet na doméně kostera.cz.
 */
declare(strict_types=1);

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception as MailException;

require __DIR__ . '/lib/PHPMailer/Exception.php';
require __DIR__ . '/lib/PHPMailer/PHPMailer.php';
require __DIR__ . '/lib/PHPMailer/SMTP.php';

const TYPES = ['Nabídku sortimentu', 'Vzorky', 'Vývoj směsi na míru', 'Něco jiného'];
const MIN_FILL_SECONDS = 3;      // rychlejší vyplnění = robot
const MAX_ATTACHMENT = 5 * 1024 * 1024;     // největší povolená příloha (5 MB)
const ATTACHMENT_EXT = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'odt', 'ods', 'csv', 'txt', 'jpg', 'jpeg', 'png'];
const RATE_WINDOW = 600;         // 10 minut

$wantsJson = stripos($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json') !== false;
// jazyk formuláře (anglická verze webu posílá lang=en)
$lang = (($_POST['lang'] ?? '') === 'en') ? 'en' : 'cs';
/** Text podle jazyka formuláře. */
function t(string $cs, string $en): string
{
    return $GLOBALS['lang'] === 'en' ? $en : $cs;
}

/** Ukončí požadavek: JSON pro JavaScript, přesměrování pro formulář bez JavaScriptu. */
function respond(int $status, array $body, bool $json): void
{
    if ($json) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode($body, JSON_UNESCAPED_UNICODE);
    } else {
        $state = $body['ok'] ? 'odeslano' : 'chyba';
        $page = $GLOBALS['lang'] === 'en' ? '../en/index.html' : '../index.html';
        header('Location: ' . $page . '?formular=' . $state . '#kontakt', true, 303);
    }
    exit;
}

/** Jednořádkový text bez řídicích znaků (ochrana hlaviček e-mailu). */
function line(string $s, int $max): string
{
    $s = trim(preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $s) ?? '');
    return mb_substr($s, 0, $max);
}

/** Víceřádkový text (zpráva) – zachová odřádkování, odstraní ostatní řídicí znaky. */
function text(string $s, int $max): string
{
    $s = str_replace(["\r\n", "\r"], "\n", $s);
    $s = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/u', '', $s) ?? '');
    return mb_substr($s, 0, $max);
}

// ---------- základní kontroly ----------
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    respond(405, ['ok' => false, 'message' => t('Použijte formulář na webu.', 'Please use the form on the website.')], true);
}

$configFile = __DIR__ . '/config.php';
if (!is_file($configFile)) {
    error_log('[poptavka] chybí api/config.php');
    respond(500, ['ok' => false, 'message' => t('Formulář zatím není nastavený.', 'The form is not set up yet.')], $wantsJson);
}
$cfg = require $configFile;

// odesílat smí jen web firmy (prohlížeč posílá Origin u každého POST požadavku)
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && !in_array(rtrim($origin, '/'), $cfg['allowed_origins'], true)) {
    respond(403, ['ok' => false, 'message' => t('Nepovolený původ požadavku.', 'Request origin not allowed.')], $wantsJson);
}

// příliš velký požadavek: PHP zahodí celé tělo (včetně polí), proto se pozná podle prázdného $_POST
if (!$_POST && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0 && stripos($_SERVER['CONTENT_TYPE'] ?? '', 'multipart/') !== false) {
    respond(413, ['ok' => false, 'message' => t('Příloha je příliš velká (nejvýše 5 MB).', 'The attachment is too large (5 MB at most).'), 'errors' => ['attachment' => t('Soubor je příliš velký (nejvýše 5 MB).', 'The file is too large (5 MB at most).')]], $wantsJson);
}

// ---------- data ----------
$in = $_POST;
if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== false) {
    $in = json_decode((string) file_get_contents('php://input'), true) ?: [];
}
$get = static fn(string $k): string => is_string($in[$k] ?? null) ? $in[$k] : '';

// ---------- ochrana proti spamu ----------
// 1) skryté pole – člověk ho nevidí a nevyplní
if ($get('web') !== '') {
    respond(200, ['ok' => true], $wantsJson);          // robotovi tváříme úspěch
}
// 2) čas vyplnění (čas načtení formuláře v ms posílá JavaScript)
$started = (int) $get('t');
if ($started > 0) {
    $elapsed = time() - intdiv($started, 1000);
    if ($elapsed < MIN_FILL_SECONDS) {
        respond(200, ['ok' => true], $wantsJson);
    }
}
// 3) limit odeslání z jedné IP adresy
$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$rateFile = sys_get_temp_dir() . '/jkfood-poptavka-' . hash('sha256', $ip . __DIR__);
$hits = array_filter(
    is_file($rateFile) ? (array) json_decode((string) file_get_contents($rateFile), true) : [],
    static fn($ts) => is_int($ts) && $ts > time() - RATE_WINDOW
);
if (count($hits) >= (int) $cfg['rate_limit']) {
    respond(429, ['ok' => false, 'message' => t('Odeslali jste několik poptávek za sebou. Zkuste to prosím za pár minut, nebo nám zavolejte.', 'You have sent several enquiries in a row. Please try again in a few minutes or give us a call.')], $wantsJson);
}

// ---------- kontrola polí ----------
$name    = line($get('name'), 120);
$company = line($get('company'), 160);
$email   = line($get('email'), 200);
$tel     = line($get('tel'), 40);
$type    = line($get('type'), 60);
$product = line($get('produkt'), 160);
$sector  = line($get('sector'), 120);
$volume  = line($get('volume'), 80);
$message = text($get('message'), 5000);

$errors = [];
if ($name === '') {
    $errors['name'] = t('Vyplňte prosím jméno.', 'Please enter your name.');
}
if ($email === '' || !PHPMailer::validateAddress($email)) {
    $errors['email'] = t('Zadejte prosím platný e-mail.', 'Please enter a valid e-mail address.');
}
if ($tel !== '' && !preg_match('/^[+0-9 ()\/-]{6,40}$/', $tel)) {
    $errors['tel'] = t('Telefon může obsahovat jen čísla, mezery a znak +.', 'The phone number may contain only digits, spaces and +.');
}
if ($message === '') {
    $errors['message'] = t('Napište nám prosím, o co máte zájem.', 'Please tell us what you are interested in.');
}
if (!in_array($type, TYPES, true)) {
    $type = 'Něco jiného';
}

// příloha (nepovinná): receptura, specifikace… – kontrola přípony, velikosti a obsahu, nikam se neukládá, jen se připojí k e-mailu
$attachment = null;
$file = $_FILES['attachment'] ?? null;
if (is_array($file) && ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
    $tooBig = t('Soubor je příliš velký (nejvýše 5 MB).', 'The file is too large (5 MB at most).');
    if (in_array($file['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) || (int) $file['size'] > MAX_ATTACHMENT) {
        $errors['attachment'] = $tooBig;
    } elseif ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file((string) $file['tmp_name'])) {
        $errors['attachment'] = t('Soubor se nepodařilo nahrát, zkuste to prosím znovu.', 'The file could not be uploaded, please try again.');
    } else {
        $orig = preg_replace('/[^A-Za-z0-9._ \-]+/', '_', basename((string) $file['name'])) ?: 'priloha';
        $orig = mb_substr($orig, -100);
        $ext = strtolower(pathinfo($orig, PATHINFO_EXTENSION));
        $mime = function_exists('mime_content_type') ? (string) @mime_content_type($file['tmp_name']) : '';
        $executable = $mime !== '' && preg_match('#^(text/x-php|text/html|application/x-httpd-php|application/x-dosexec|application/x-executable|application/x-sh|application/javascript)#', $mime);
        $isPdf = $ext !== 'pdf' || strncmp((string) file_get_contents($file['tmp_name'], false, null, 0, 5), '%PDF-', 5) === 0;
        if (!in_array($ext, ATTACHMENT_EXT, true) || $executable || !$isPdf) {
            $errors['attachment'] = t('Tento typ souboru nelze přiložit. Povoleno: PDF, Word, Excel, obrázek.', 'This file type cannot be attached. Allowed: PDF, Word, Excel, image.');
        } else {
            $attachment = ['path' => $file['tmp_name'], 'name' => $orig, 'size' => (int) $file['size']];
        }
    }
}

if ($errors) {
    respond(422, ['ok' => false, 'message' => t('Zkontrolujte prosím označená pole.', 'Please check the highlighted fields.'), 'errors' => $errors], $wantsJson);
}

// ---------- e-mail ----------
function mailer(array $cfg): PHPMailer
{
    $m = new PHPMailer(true);
    $m->isSMTP();
    $m->Host       = $cfg['smtp_host'];
    $m->Port       = (int) $cfg['smtp_port'];
    if ($cfg['smtp_secure'] === 'ssl') {
        $m->SMTPSecure = PHPMailer::ENCRYPTION_SMTPS;       // port 465
    } elseif ($cfg['smtp_secure'] === 'tls') {
        $m->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;    // port 587
    } else {
        $m->SMTPAutoTLS = false;                            // bez šifrování (jen interní relay hostingu)
    }
    $m->SMTPAuth   = $cfg['smtp_user'] !== '';
    $m->Username   = $cfg['smtp_user'];
    $m->Password   = $cfg['smtp_pass'];
    $m->Timeout    = 15;
    $m->CharSet    = PHPMailer::CHARSET_UTF8;
    $m->Encoding   = PHPMailer::ENCODING_BASE64;
    $m->setFrom($cfg['from_email'], $cfg['from_name']);
    if (!empty($cfg['debug'])) {
        $m->SMTPDebug   = 2;
        $m->Debugoutput = static function ($str) { error_log('[poptavka smtp] ' . trim($str)); };
    }
    return $m;
}

$h = static fn(string $s): string => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
$subject = ($lang === 'en' ? '[EN] ' : '') . 'Poptávka: ' . ($product !== '' ? $product : $type) . ' – ' . ($company !== '' ? $company : $name);

$rows = [
    'Jméno'      => $name,
    'Firma'      => $company,
    'E-mail'     => $email,
    'Telefon'    => $tel,
    'Zájem o'    => $type,
    'Výrobek'    => $product,
    'Obor / výroba' => $sector,
    'Odhadovaný objem' => $volume,
    'Příloha'    => $attachment ? $attachment['name'] . ' (' . max(1, (int) round($attachment['size'] / 1024)) . ' kB)' : '',
    'Jazyk'      => $lang === 'en' ? 'angličtina (odpovězte anglicky)' : '',
];
$plain = "Nová poptávka z webu kostera.cz\n\n";
$html  = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1F1A19">'
       . '<h2 style="color:#A7110C;margin:0 0 16px">Nová poptávka z webu</h2><table cellpadding="6" style="border-collapse:collapse">';
foreach ($rows as $label => $value) {
    if ($value === '') {
        continue;
    }
    $plain .= $label . ':' . str_repeat(' ', max(1, 11 - mb_strlen($label))) . "$value\n";
    $cell = $label === 'E-mail' ? '<a href="mailto:' . $h($value) . '">' . $h($value) . '</a>'
          : ($label === 'Telefon' ? '<a href="tel:' . $h(preg_replace('/[^+0-9]/', '', $value)) . '">' . $h($value) . '</a>' : $h($value));
    $html .= '<tr><td style="color:#675D5B;padding-right:16px">' . $h($label) . '</td><td><b>' . $cell . '</b></td></tr>';
}
$plain .= "\nZpráva:\n$message\n\n—\nOdpovědět můžete přímo na tento e-mail.";
$html  .= '</table><p style="color:#675D5B;margin:20px 0 6px">Zpráva:</p>'
        . '<div style="white-space:pre-wrap;border-left:3px solid #A7110C;padding:8px 14px;background:#FBF4F3">' . $h($message) . '</div>'
        . '<p style="color:#675D5B;font-size:13px;margin-top:20px">Odpovědět můžete přímo na tento e-mail.</p></div>';

try {
    $m = mailer($cfg);
    foreach ($cfg['to'] as $to) {
        $m->addAddress($to);
    }
    $m->addReplyTo($email, $name);
    if ($attachment) {
        $m->addAttachment($attachment['path'], $attachment['name']);
    }
    $m->Subject = $subject;
    $m->isHTML(true);
    $m->Body    = $html;
    $m->AltBody = $plain;
    $m->send();
} catch (MailException $e) {
    error_log('[poptavka] odeslání selhalo: ' . $e->getMessage());
    respond(502, ['ok' => false, 'message' => t('Poptávku se nepodařilo odeslat. Zkuste to prosím znovu, nebo nám napište na kostera@kostera.cz.', 'Your enquiry could not be sent. Please try again or write to us at kostera@kostera.cz.')], $wantsJson);
}

// započítat do limitu až úspěšné odeslání
$hits[] = time();
@file_put_contents($rateFile, json_encode(array_values($hits)), LOCK_EX);

// potvrzení zákazníkovi – záměrně bez kopie jeho zprávy, aby formulář nešel zneužít k rozesílání spamu
if (!empty($cfg['send_confirmation'])) {
    try {
        $c = mailer($cfg);
        $c->addAddress($email, $name);
        $c->addReplyTo($cfg['to'][0], 'J.K.FOOD');
        $c->isHTML(true);
        if ($lang === 'en') {
            $c->Subject = 'We have received your enquiry – J.K.FOOD';
            $c->Body = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1F1A19">'
                     . '<p>Hello,</p><p>thank you for your enquiry. It has arrived safely and we will get back to you as soon as possible, usually within one working day.</p>'
                     . '<p>If it is urgent, please call <a href="tel:+420556310205">+420 556 310 205</a>.</p>'
                     . '<p>Kind regards<br><b>Jaroslav Kostera, J.K.FOOD s.r.o.</b><br>Větřkovice 243, 747 43 Větřkovice, Czech Republic</p></div>';
            $c->AltBody = "Hello,\n\nthank you for your enquiry. It has arrived safely and we will get back to you as soon as possible, usually within one working day.\n"
                        . "If it is urgent, please call +420 556 310 205.\n\nKind regards\nJaroslav Kostera, J.K.FOOD s.r.o.\nVětřkovice 243, 747 43 Větřkovice, Czech Republic";
        } else {
            $c->Subject = 'Vaše poptávka dorazila – J.K.FOOD';
            $c->Body = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1F1A19">'
                     . '<p>Dobrý den,</p><p>děkujeme za Vaši poptávku. Dorazila v pořádku a ozveme se Vám co nejdříve, obvykle do jednoho pracovního dne.</p>'
                     . '<p>Pokud spěcháte, volejte <a href="tel:+420556310205">+420 556 310 205</a>.</p>'
                     . '<p>S pozdravem<br><b>Jaroslav Kostera, J.K.FOOD s.r.o.</b><br>Větřkovice 243, 747 43 Větřkovice</p></div>';
            $c->AltBody = "Dobrý den,\n\nděkujeme za Vaši poptávku. Dorazila v pořádku a ozveme se Vám co nejdříve, obvykle do jednoho pracovního dne.\n"
                        . "Pokud spěcháte, volejte +420 556 310 205.\n\nS pozdravem\nJaroslav Kostera, J.K.FOOD s.r.o.\nVětřkovice 243, 747 43 Větřkovice";
        }
        $c->send();
    } catch (MailException $e) {
        error_log('[poptavka] potvrzení zákazníkovi selhalo: ' . $e->getMessage());   // poptávka už odešla, zákazníka tím nestrašíme
    }
}

respond(200, ['ok' => true], $wantsJson);
