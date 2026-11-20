<?php

namespace Tests\Feature;

use App\Jobs\ExtractFileTextJob;
use App\Models\Department;
use App\Models\StoredFile;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\Support\ActsAsUsers;
use Tests\Support\UsesDiscoveryServices;
use Tests\TestCase;

/**
 * Phase 4 (Module 4) — Apache Tika text extraction.
 *
 * The job's contract is exercised with a faked Tika HTTP endpoint
 * (deterministic), and the REAL local Tika server is verified with
 * real fixtures (a .docx and a .pdf carrying known Arabic text, and
 * an image-only PDF that must come back as no_text — never OCR).
 */
class ExtractionTest extends TestCase
{
    use RefreshDatabase;
    use ActsAsUsers;
    use UsesDiscoveryServices;

    private Department $dept;
    private User $contributor;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        config([
            'filesystems.default' => 'local',
            // No clamd in this test class: uploads settle via the
            // documented local bypass so extraction can be isolated.
            'files.scan_required' => false,
        ]);

        $this->dept = Department::factory()->create(['name' => 'القسم']);
        $this->contributor = User::factory()->create([
            'role' => User::ROLE_CONTRIBUTOR,
            'department_id' => $this->dept->id,
            'clearance' => User::CLEARANCE_INTERNAL,
            'password' => 'password123',
        ]);
    }

    private function upload(string $name, string $contents): StoredFile
    {
        $this->asUser($this->contributor);
        $response = $this->postJson('/api/files', [
            'file' => UploadedFile::fake()->createWithContent($name, $contents),
            'department_id' => $this->dept->id,
        ]);
        $response->assertCreated();

        return StoredFile::findOrFail($response->json('data.id'));
    }

    public function test_extraction_job_stores_text_and_marks_done(): void
    {
        Http::fake([
            '*:8102/tika' => Http::response("نص مستخرج من الملف\nسطر ثانٍ", 200),
        ]);

        $file = $this->upload('report.txt', 'raw bytes here');

        $file->refresh();
        $this->assertSame(StoredFile::EXTRACTION_DONE, $file->extraction_status);
        $this->assertStringContainsString('نص مستخرج من الملف', (string) $file->extracted_text);
    }

    public function test_empty_tika_result_marks_no_text_and_api_exposes_the_message_key(): void
    {
        Http::fake([
            '*:8102/tika' => Http::response("  \n\n", 200),
        ]);

        $file = $this->upload('scan.pdf', '%PDF-fake-bytes');

        $file->refresh();
        $this->assertSame(StoredFile::EXTRACTION_NO_TEXT, $file->extraction_status);
        $this->assertNull($file->extracted_text);

        $this->asUser($this->contributor);
        $this->getJson('/api/files/'.$file->id)
            ->assertOk()
            ->assertJsonPath('data.extraction_status', 'no_text')
            ->assertJsonPath('data.extraction_note', 'file_scanned_no_text');
    }

    public function test_unsupported_type_is_skipped_without_calling_tika(): void
    {
        $tikaCalls = 0;
        Http::fake([
            '*:8102/tika' => function () use (&$tikaCalls) {
                $tikaCalls++;

                return Http::response('should never be seen', 200);
            },
        ]);

        $file = $this->upload('archive.zip', 'PK fake zip bytes');

        $file->refresh();
        $this->assertSame(StoredFile::EXTRACTION_UNSUPPORTED, $file->extraction_status);
        $this->assertSame(0, $tikaCalls);
    }

    public function test_tika_failure_marks_failed_and_file_stays_available(): void
    {
        Http::fake([
            '*:8102/tika' => Http::response('boom', 500),
        ]);

        $file = $this->upload('report.txt', 'some bytes');

        $file->refresh();
        $this->assertSame(StoredFile::EXTRACTION_FAILED, $file->extraction_status);
        $this->assertSame(StoredFile::STATE_AVAILABLE, $file->state);
    }

    public function test_extraction_job_ignores_files_that_are_not_settled(): void
    {
        Http::fake(['*:8102/tika' => Http::response('text', 200)]);

        $file = StoredFile::factory()->create([
            'department_id' => $this->dept->id,
            'owner_id' => $this->contributor->id,
            'state' => StoredFile::STATE_CHECKING,
            'extraction_status' => StoredFile::EXTRACTION_PENDING,
        ]);

        (new ExtractFileTextJob($file->id))->handle(app(\App\Services\TikaClient::class));

        $this->assertSame(StoredFile::EXTRACTION_PENDING, $file->refresh()->extraction_status);
    }

    // -----------------------------------------------------------------
    // Real Tika server (127.0.0.1:8102) with real fixtures.
    // -----------------------------------------------------------------

    public function test_real_tika_extracts_arabic_from_docx_and_pdf(): void
    {
        $this->requireTika();

        $docx = $this->upload('arabic.docx', $this->minimalDocx('اجتماع إدارة المعرفة الأسبوعي'));
        $docx->refresh();
        $this->assertSame(StoredFile::EXTRACTION_DONE, $docx->extraction_status);
        $this->assertStringContainsString('اجتماع إدارة المعرفة', (string) $docx->extracted_text);

        $pdf = $this->upload('arabic.pdf', $this->arabicPdf());
        $pdf->refresh();
        $this->assertSame(StoredFile::EXTRACTION_DONE, $pdf->extraction_status);
        $this->assertStringContainsString('البلورة', (string) $pdf->extracted_text);
    }

    public function test_real_tika_image_only_pdf_is_no_text(): void
    {
        $this->requireTika();

        $file = $this->upload('scanned.pdf', $this->imageOnlyPdf());

        $file->refresh();
        $this->assertSame(StoredFile::EXTRACTION_NO_TEXT, $file->extraction_status);
        $this->assertNull($file->extracted_text);
    }

    /** A minimal valid .docx (zip of XML parts) carrying one Arabic line. */
    private function minimalDocx(string $text): string
    {
        $path = tempnam(sys_get_temp_dir(), 'docx').'.zip';
        $zip = new \ZipArchive;
        $zip->open($path, \ZipArchive::CREATE | \ZipArchive::OVERWRITE);
        $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
        $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
        $zip->addFromString('word/document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>'.$text.'</w:t></w:r></w:p></w:body></w:document>');
        $zip->close();

        $bytes = (string) file_get_contents($path);
        @unlink($path);

        return $bytes;
    }

    /** A real PDF with a real Arabic text layer, rendered by mPDF + Almarai. */
    private function arabicPdf(): string
    {
        $regular = storage_path('fonts/Almarai-Regular.ttf');
        if (! is_file($regular)) {
            $this->markTestSkipped('Almarai font not installed locally (see backend/README "PDF export").');
        }

        $mpdf = new \Mpdf\Mpdf([
            'tempDir' => storage_path('app/mpdf'),
            'fontDir' => [dirname($regular)],
            'fontdata' => ['almarai' => ['R' => 'Almarai-Regular.ttf', 'B' => 'Almarai-Bold.ttf']],
            'default_font' => 'almarai',
        ]);
        $mpdf->WriteHTML('<div dir="rtl" style="font-family: almarai;"><h1>دليل إجراءات السلامة</h1><p>هذا مستند عربي يحتوي على كلمة مميزة: البلورة</p></div>');

        return $mpdf->Output('', 'S');
    }

    /** A one-page PDF whose only content is a JPEG image — no text layer. */
    private function imageOnlyPdf(): string
    {
        $jpeg = base64_decode('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q==');

        $content = 'q 200 0 0 200 50 50 cm /Im1 Do Q';
        $objects = [
            '<< /Type /Catalog /Pages 2 0 R >>',
            '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>',
            '<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '.strlen($jpeg)." >>\nstream\n".$jpeg."\nendstream",
            '<< /Length '.strlen($content)." >>\nstream\n".$content."\nendstream",
        ];

        $pdf = "%PDF-1.4\n";
        $offsets = [];
        foreach ($objects as $i => $body) {
            $offsets[] = strlen($pdf);
            $pdf .= ($i + 1)." 0 obj\n".$body."\nendobj\n";
        }
        $xref = strlen($pdf);
        $pdf .= 'xref'."\n".'0 '.(count($objects) + 1)."\n0000000000 65535 f \n";
        foreach ($offsets as $offset) {
            $pdf .= sprintf("%010d 00000 n \n", $offset);
        }
        $pdf .= 'trailer'."\n".'<< /Size '.(count($objects) + 1)." /Root 1 0 R >>\nstartxref\n".$xref."\n%%EOF";

        return $pdf;
    }
}
