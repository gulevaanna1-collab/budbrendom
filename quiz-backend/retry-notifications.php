<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
$config=require $argv[1];
$db=new PDO('sqlite:'.$config['private_dir'].'/brand-test.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
require __DIR__.'/notify.php';
$ids=$db->query('SELECT id FROM registrations WHERE notified_at IS NULL ORDER BY created_at LIMIT 20')->fetchAll(PDO::FETCH_COLUMN);
foreach($ids as $id){try{notifyRegistration($db,$config,$id);}catch(Throwable $e){fwrite(STDERR,"Notification remains queued\n");}}
