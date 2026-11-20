<?php

namespace App\Services;

use Illuminate\Support\Facades\Log;
use Mpdf\Mpdf;
use RuntimeException;

/**
 * Renders a note as a printable PDF with mPDF.
 *
 * Arabic needs real OpenType shaping (connected letters, lam-alef
 * ligatures, RTL). mPDF does this with useOTL on a font whose GSUB tables
 * it can parse. The project uses Almarai: its GSUB uses only single and
 * ligature substitutions, which mPDF fully supports. (Noto Naskh Arabic
 * and Amiri were evaluated and rejected — their required ligatures are
 * implemented as GSUB contextual substitutions Format 3, which mPDF
 * explicitly does not support and refuses with a FontException.)
 *
 * The font files are binaries, so they are not committed: the Docker
 * image downloads them at build time and local development downloads
 * them into storage/fonts/ once (gitignored). The paths come from
 * config/pdf.php (PDF_FONT_PATH). A missing font is a loud failure —
 * logged, and the request is refused — never a silent fallback to a
 * font that would print disconnected Arabic letters.
 */
class PdfExportService
{
    /**
     * Build the PDF bytes for a note title + rendered HTML body.
     *
     * @throws RuntimeException when the Arabic font is not installed.
     */
    public function render(string $title, string $bodyHtml): string
    {
        $regular = (string) config('pdf.font_path');
        $bold = (string) (config('pdf.font_bold_path') ?: dirname($regular).'/Almarai-Bold.ttf');

        foreach (['regular' => $regular, 'bold' => $bold] as $kind => $path) {
            if (! is_file($path)) {
                Log::error('PDF export failed: Arabic font file is missing.', [
                    'kind' => $kind,
                    'path' => $path,
                ]);

                throw new RuntimeException(
                    "PDF font ({$kind}) not found at {$path}. "
                    .'Download the Almarai font into storage/fonts/ — see backend/README.md, "PDF export".'
                );
            }
        }

        $tempDir = (string) config('pdf.temp_dir');
        if (! is_dir($tempDir)) {
            mkdir($tempDir, 0775, true);
        }

        $family = (string) config('pdf.font_family');

        $mpdf = new Mpdf([
            'mode' => 'utf-8',
            'format' => 'A4',
            'tempDir' => $tempDir,
            'fontDir' => [dirname($regular)],
            'fontdata' => [
                $family => [
                    'R' => basename($regular),
                    'B' => basename($bold),
                    // Full OpenType layout: this is what connects the
                    // Arabic letters and forms the ligatures.
                    'useOTL' => 0xFF,
                ],
            ],
            'default_font' => $family,
            // Never substitute another font behind our back: the
            // configured font is the only one used, so a configuration
            // problem surfaces instead of silently changing the output.
            'autoScriptToLang' => false,
            'autoLangToFont' => false,
        ]);

        $mpdf->SetDirectionality('rtl');
        $mpdf->SetTitle($title);

        $html = '<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8">'
            .'<style>'
            .'body { font-family: '.$family.'; font-size: 12pt; line-height: 1.8; color: #1a1a1a; }'
            .'h1 { font-size: 19pt; margin: 0 0 14pt 0; }'
            .'h2 { font-size: 15pt; } h3 { font-size: 13pt; }'
            .'table { border-collapse: collapse; width: 100%; }'
            .'th, td { border: 0.5pt solid #999; padding: 4pt 6pt; text-align: right; }'
            .'a { color: #1d4ed8; text-decoration: none; }'
            .'.unavailable { color: #888; }'
            .'</style></head><body>'
            .'<h1>'.e($title).'</h1>'
            .$bodyHtml
            .'</body></html>';

        // mPDF raises PHP warnings for some font/content edge cases; under
        // Laravel those become exceptions. Mask warnings/notices for the
        // duration of the render only — real mPDF errors still throw.
        $previous = error_reporting(E_ALL & ~E_WARNING & ~E_NOTICE & ~E_DEPRECATED);
        try {
            $mpdf->WriteHTML($html);

            return $mpdf->Output('', 'S');
        } finally {
            error_reporting($previous);
        }
    }
}
