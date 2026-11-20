<?php

/**
 * A tiny fake clamd for tests: speaks just enough of the INSTREAM
 * protocol to verify ClamAvService's real socket code.
 *
 *   php FakeClamdServer.php <port>
 *
 * Protocol: the client sends "zINSTREAM\0", then length-prefixed
 * chunks (4-byte big-endian length + bytes), then a zero length.
 * The server answers "stream: OK\0", or "stream: … FOUND\0" when the
 * streamed bytes contain the EICAR test marker.
 *
 * Usage in tests: start it with proc_open in setUp, stop it in
 * tearDown, and point files.clamav_host / files.clamav_port at it.
 */

$port = (int) ($argv[1] ?? 13310);
$server = stream_socket_server("tcp://127.0.0.1:{$port}", $errno, $errstr);
if ($server === false) {
    fwrite(STDERR, "cannot listen: {$errstr}\n");
    exit(1);
}

fwrite(STDOUT, "READY\n");
fflush(STDOUT);

function read_exact($socket, int $length): string
{
    $data = '';
    while (strlen($data) < $length) {
        $part = fread($socket, $length - strlen($data));
        if ($part === false || $part === '') {
            break;
        }
        $data .= $part;
    }

    return $data;
}

while ($conn = @stream_socket_accept($server, 30)) {
    // Command line, null-terminated (e.g. "zINSTREAM").
    $command = '';
    while (($ch = fread($conn, 1)) !== false && $ch !== '' && $ch !== "\0") {
        $command .= $ch;
    }

    if (! str_contains($command, 'INSTREAM')) {
        fwrite($conn, "stream: UNKNOWN COMMAND ERROR\0");
        fclose($conn);
        continue;
    }

    $payload = '';
    while (true) {
        $header = read_exact($conn, 4);
        if (strlen($header) < 4) {
            break;
        }
        $size = unpack('N', $header)[1];
        if ($size === 0) {
            break;
        }
        $payload .= read_exact($conn, $size);
    }

    if (str_contains($payload, 'EICAR-STANDARD-ANTIVIRUS-TEST')) {
        fwrite($conn, "stream: Eicar-Test-Signature FOUND\0");
    } else {
        fwrite($conn, "stream: OK\0");
    }
    fclose($conn);
}
