<?php
declare(strict_types=1);
function notifyRegistration(PDO $db,array $config,string $id): bool {
 $q=$db->prepare('SELECT created_at,payload,notified_at FROM registrations WHERE id=?');$q->execute([$id]);$row=$q->fetch(PDO::FETCH_ASSOC);
 if(!$row||$row['notified_at'])return true;
 $p=json_decode($row['payload'],true,32,JSON_THROW_ON_ERROR);
 $dataPath=$config['test_data_file']??'';
 if(!is_file($dataPath))throw new RuntimeException('Missing test data');
 $data=json_decode(file_get_contents($dataPath),true,32,JSON_THROW_ON_ERROR);
 $body="Новое прохождение теста «Будь брендом»\nНомер: $id\nДата: {$row['created_at']}\nИмя: {$p['name']}\nEmail: {$p['email']}\nTelegram: {$p['telegram']}\n\n";
 foreach($p['priorities'] as $i)$body.='Приоритет: '.$data['results'][$i]['title']."\n";
 $body.="\nОтветы:\n";foreach($p['answers'] as $i=>$a)$body.=($i+1).'. '.$data['questions'][$i]['title']."\n".$data['questions'][$i]['options'][$a]."\n\n";
 $body.='Источник: '.json_encode($p['source'],JSON_UNESCAPED_UNICODE)."\nСогласие: {$p['consent_version']}\nРегистрация не включает согласие на рекламную рассылку.\n";
 $from=$config['mail_from']??'';
 if(!filter_var($from,FILTER_VALIDATE_EMAIL)||preg_match('/[\r\n]/',$from))throw new RuntimeException('Invalid sender');
 $headers=['From'=>'Будь брендом <'.$from.'>','Reply-To'=>$p['email'],'MIME-Version'=>'1.0','Content-Type'=>'text/plain; charset=UTF-8'];
 $subject='=?UTF-8?B?'.base64_encode('Новый результат теста — Будь брендом').'?=';
 if(!mail('a.guleva@yandex.ru',$subject,$body,$headers))return false;
 $db->prepare('UPDATE registrations SET notified_at=? WHERE id=?')->execute([gmdate('c'),$id]);return true;
}
