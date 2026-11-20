<?php

namespace App\Services;

use Illuminate\Support\Facades\Log;

/**
 * Talks to ClamAV's clamd over TCP using the INSTREAM protocol: the
 * file bytes are streamed in length-prefixed chunks and clamd answers
 * "stream: OK" or "stream: <signature> FOUND".
 *
 * A file becomes Available ONLY after a clean scan. When the scan
 * cannot run (clamd unreachable) the result is "unavailable" and the
 * file stays in Checking — never silently available. Environments
 * without clamd (local dev / tests) may set FILES_SCAN_REQUIRED=false,
 * which makes scan() report "skipped".
 */
class ClamAvService
{
    public const RESULT_OK = 'ok';
    public const RESULT_INFECTED = 'infected';
    public const RESULT_UNAVAILABLE = 'unavailable';
    public const RESULT_SKIPPED = 'skipped';

    public function scan(string $contents): string
    {
        if (! config('files.scan_required', true)) {
            return self::RESULT_SKIPPED;
        }

        $host = (string) config('files.clamav_host');
        $port = (int) config('files.clamav_port');
        $timeout = (int) config('files.clamav_timeout', 30);

        $socket = @stream_socket_client("tcp://{$host}:{$port}", $errno, $errstr, $timeout);
        if ($socket === false) {
            Log::warning('ClamAV unreachable', ['host' => $host, 'port' => $port, 'error' => $errstr]);

            return self::RESULT_UNAVAILABLE;
        }

        stream_set_timeout($socket, $timeout);

        try {
            fwrite($socket, "zINSTREAM\0");
            $offset = 0;
            $length = strlen($contents);
            while ($offset < $length) {
                $chunk = substr($contents, $offset, 8192);
                fwrite($socket, pack('N', strlen($chunk)).$chunk);
                $offset += strlen($chunk);
            }
            fwrite($socket, pack('N', 0));

            $response = '';
            while (! feof($socket)) {
                $part = fread($socket, 1024);
                if ($part === false || $part === '') {
                    break;
                }
                $response .= $part;
                if (str_contains($response, "\0")) {
                    break;
                }
            }
        } catch (\Throwable $e) {
            Log::warning('ClamAV scan failed', ['error' => $e->getMessage()]);
            fclose($socket);

            return self::RESULT_UNAVAILABLE;
        }

        fclose($socket);
        $response = trim(str_replace("\0", '', $response));

        if (str_contains($response, 'FOUND')) {
            return self::RESULT_INFECTED;
        }
        if (str_contains($response, 'OK')) {
            return self::RESULT_OK;
        }

        Log::warning('ClamAV unexpected response', ['response' => $response]);

        return self::RESULT_UNAVAILABLE;
    }
}
