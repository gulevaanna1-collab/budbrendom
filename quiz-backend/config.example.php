<?php
// Place the filled file outside the public web root. No passwords belong in GitHub.
return [
 'enabled'=>false, // Enable only after consent/policy, Russian location and mail are verified.
 'origin'=>'https://test.budbrendom.ru',
 'private_dir'=>'/ABSOLUTE/PATH/OUTSIDE/public_html/private',
 'rate_limit_secret'=>'REPLACE_WITH_RANDOM_64_HEX_CHARACTERS',
 'mail_from'=>'noreply@budbrendom.ru', // Create/verify domain sender in hosting first.
 'test_data_file'=>'/ABSOLUTE/PATH/TO/public_html/brand-test-data.json',
];
