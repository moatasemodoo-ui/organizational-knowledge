<?php

return [

    /*
    |--------------------------------------------------------------------------
    | PDF export (Module 2 — note export as PDF)
    |--------------------------------------------------------------------------
    |
    | PDFs are rendered with mPDF and the Almarai Arabic font. The font is a
    | binary file, so it is NOT committed to the repository: the Docker image
    | downloads it during the build, and local development downloads it once
    | into storage/fonts/ (gitignored). See backend/README.md, "PDF export".
    |
    | PDF_FONT_PATH points at the Regular font file; the Bold file is
    | expected next to it unless PDF_FONT_BOLD_PATH is set. If the font is
    | missing, PDF export fails with a clear logged error — it never falls
    | back silently to a font that cannot shape Arabic.
    |
    */

    'font_path' => env('PDF_FONT_PATH', storage_path('fonts/Almarai-Regular.ttf')),

    'font_bold_path' => env('PDF_FONT_BOLD_PATH'),

    'font_family' => 'almarai',

    // mPDF font-metrics cache and temp files.
    'temp_dir' => storage_path('app/mpdf'),

];
