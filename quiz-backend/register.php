<?php
declare(strict_types=1);
// Deploy as public_html/api/register.php. Never put config or database under public_html.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
ini_set('display_errors', '0');
umask(0077);
function respond(array $body, int $status = 200): never { http_response_code($status); echo json_encode($body, JSON_UNESCAPED_UNICODE); exit; }
$configPath = getenv('BRAND_TEST_CONFIG') ?: dirname(__DIR__, 2) . '/private/brand-test-config.php';
if (!is_file($configPath)) respond(['error'=>'Регистрация не настроена'],503);
$config = require $configPath;
if (empty($config['enabled']) || empty($config['private_dir']) || empty($config['origin'])) respond(['error'=>'Регистрация не настроена'],503);
$privateDir = realpath($config['private_dir']); $documentRoot = realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
if (!$privateDir || !$documentRoot || str_starts_with($privateDir . '/', $documentRoot . '/')) respond(['error'=>'Ошибка конфигурации хранения'],503);
if (empty($_SERVER['HTTPS']) || $_SERVER['HTTPS'] === 'off') respond(['error'=>'Требуется HTTPS'],400);
session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Strict']);
session_start();
$_SESSION['csrf'] ??= bin2hex(random_bytes(32));
function db(string $privateDir): PDO {
  $db = new PDO('sqlite:' . $privateDir . '/brand-test.sqlite', null, null, [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
  $db->exec('PRAGMA busy_timeout=5000');
  $db->exec('CREATE TABLE IF NOT EXISTS registrations (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, payload TEXT NOT NULL, notified_at TEXT)');
  $db->exec('CREATE TABLE IF NOT EXISTS limits (id TEXT PRIMARY KEY, window_start INTEGER NOT NULL, counter INTEGER NOT NULL)');
  return $db;
}
try {
 $db = db($privateDir);
 if ($_SERVER['REQUEST_METHOD'] === 'GET') respond(['ready'=>true,'csrf'=>$_SESSION['csrf']]);
 if ($_SERVER['REQUEST_METHOD'] !== 'POST') respond(['error'=>'Метод не поддерживается'],405);
 if (($_SERVER['HTTP_ORIGIN'] ?? '') !== $config['origin']) respond(['error'=>'Недопустимый источник'],403);
 if (!hash_equals($_SESSION['csrf'], $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) respond(['error'=>'Обнови страницу перед отправкой'],403);
 if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 16000) respond(['error'=>'Слишком большой запрос'],413);
 $raw = file_get_contents('php://input', false, null, 0, 16001);
 if (strlen($raw) > 16000) respond(['error'=>'Слишком большой запрос'],413);
 $p = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
 if (!is_array($p) || !empty($p['website'])) respond(['error'=>'Не удалось отправить форму'],400);
 $id = $p['request_id'] ?? '';
 if (!is_string($id) || !preg_match('/^[a-f0-9-]{36}$/D', $id)) respond(['error'=>'Некорректный номер запроса'],400);
 $answers=$p['answers']??[];
 if (!is_array($answers) || count($answers)!==8 || array_keys($answers)!==range(0,7)) respond(['error'=>'Ответь на все восемь вопросов'],422);
 $scores=[0,0,0,0];
 foreach($answers as $a){if(!is_int($a)||$a<0||$a>3)respond(['error'=>'Некорректный ответ'],422);$scores[$a]++;}
 $priorities=array_keys($scores,max($scores),true); // All tied directions are retained.
 $name=trim((string)($p['name']??''));$email=trim((string)($p['email']??''));$telegram=trim((string)($p['telegram']??''));
 if(strlen($name)<2||strlen($name)>400||preg_match('/[\x00-\x1f\x7f]/',$name)||strlen($email)>254||!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($telegram)>400||preg_match('/[\x00-\x1f\x7f]/',$telegram))respond(['error'=>'Проверь имя, email и Telegram'],422);
 if(($p['consent']??false)!==true||($p['version']??'')!=='2026-12-13-v1')respond(['error'=>'Подтверди согласие или обнови страницу'],422);
 // Rate limit stores only HMAC(IP), not raw IP; never trust forwarded headers.
 if(empty($config['rate_limit_secret'])) respond(['error'=>'Ошибка конфигурации'],503);
 $hash=hash_hmac('sha256',$_SERVER['REMOTE_ADDR']??'unknown',$config['rate_limit_secret']);$now=time();
 $db->beginTransaction();
 $db->prepare('DELETE FROM limits WHERE window_start < ?')->execute([$now-86400]);
 $q=$db->prepare('SELECT window_start,counter FROM limits WHERE id=?');$q->execute([$hash]);$limit=$q->fetch(PDO::FETCH_ASSOC);
 if($limit && (int)$limit['window_start']>$now-3600 && (int)$limit['counter']>=10){$db->rollBack();respond(['error'=>'Слишком много попыток. Попробуй позже.'],429);}
 $db->prepare('INSERT OR REPLACE INTO limits(id,window_start,counter) VALUES(?,?,?)')->execute([$hash,($limit&&(int)$limit['window_start']>$now-3600)?(int)$limit['window_start']:$now,($limit&&(int)$limit['window_start']>$now-3600)?(int)$limit['counter']+1:1]);
 $source=[];foreach(['utm_source','utm_medium','utm_campaign','utm_content'] as $k){if(isset($p['source'][$k])&&is_string($p['source'][$k]))$source[$k]=substr($p['source'][$k],0,120);}
 $created=(new DateTimeImmutable('now',new DateTimeZone('Europe/Moscow')))->format(DateTimeInterface::ATOM);
 $record=['name'=>$name,'email'=>$email,'telegram'=>$telegram,'answers'=>$answers,'scores'=>$scores,'priorities'=>$priorities,'source'=>$source,'consent'=>true,'consent_version'=>'2026-12-13-v1','consent_url'=>$config['origin'].'/test-consent.html','test_version'=>'2026-12-13-v1'];
 // A retry reuses the same UUID. An idempotency collision must match the submitted contact.
 $q=$db->prepare('SELECT payload FROM registrations WHERE id=?');$q->execute([$id]);$existing=$q->fetchColumn();
 if($existing!==false && $existing!==json_encode($record,JSON_UNESCAPED_UNICODE)){$db->rollBack();respond(['error'=>'Обнови страницу перед повторной регистрацией'],409);}
 if($existing===false)$db->prepare('INSERT INTO registrations(id,created_at,payload) VALUES(?,?,?)')->execute([$id,$created,json_encode($record,JSON_UNESCAPED_UNICODE)]);
 $db->commit();
 // Delivery is separate from saving. Undelivered notifications remain queued for CLI retry.
 require_once __DIR__.'/notify.php';
 try { notifyRegistration($db,$config,$id); } catch(Throwable $e) { error_log('Brand test: notification pending'); }
 respond(['ok'=>true,'registration_id'=>$id,'result'=>['scores'=>$scores,'priorities'=>$priorities]]);
} catch(Throwable $e){if(isset($db)&&$db->inTransaction())$db->rollBack();error_log('Brand test: registration error');respond(['error'=>'Не удалось сохранить регистрацию. Попробуй ещё раз.'],503);}
