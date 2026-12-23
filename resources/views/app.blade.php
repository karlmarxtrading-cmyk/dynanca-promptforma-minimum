<!doctype html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="referrer" content="no-referrer">
    <meta name="description" content="Susun prompt bebas atau dokumen DPIS menjadi paket milestone dan prompt eksekusi untuk agen AI. Dokumen diproses di browser Anda.">
    <link rel="icon" href="/brand.svg" type="image/svg+xml">
    <title>DYNANCA PromptForma</title>
    {{-- Fetch only the active workspace with the shell. Other modes stay lazy. --}}
    @vite(match (request()->path()) {
        'workspace' => ['src/main.tsx', 'src/Workspace.tsx'],
        'workspace/heavy' => ['src/main.tsx', 'src/Heavy.tsx'],
        default => 'src/main.tsx',
    })
</head>
<body>
    <div id="root"></div>
    <noscript>Aktifkan JavaScript untuk menggunakan PromptForma. Please enable JavaScript.</noscript>
</body>
</html>
