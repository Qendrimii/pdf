<?php

return [

    // Documents and the database live here, outside the project and outside OneDrive.
    'data_dir' => env('KENDRIX_DATA_DIR') ?: rtrim((string) (getenv('USERPROFILE') ?: getenv('HOME')), '/\\').DIRECTORY_SEPARATOR.'KendrixPDF',

    'max_upload_bytes' => 100 * 1024 * 1024,

];
