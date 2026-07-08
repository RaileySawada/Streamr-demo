<?php

declare(strict_types=1);

require_once __DIR__ . '/lib/tmdb.php';
require_once __DIR__ . '/lib/view.php';

$query = trim((string) ($_GET['q'] ?? ''));
$requestedType = (string) ($_GET['type'] ?? 'all');
$type = in_array($requestedType, ['all', 'movie', 'tv'], true) ? $requestedType : 'all';
$page = max(1, (int) ($_GET['page'] ?? 1));
$result = $query !== '' ? steamr_search($query, $type, $page) : ['items' => [], 'page' => 1, 'total_pages' => 1, 'total_results' => 0];

echo steamr_head('Search — Streamr');
?>
<body class="search-page">
<?= steamr_header('search') ?>
<main class="search-layout">
    <aside class="search-panel">
        <span class="eyebrow">Find your next story</span>
        <h1>Search</h1>
        <form method="get">
            <label for="q">Title</label>
            <input id="q" name="q" type="search" value="<?= htmlspecialchars($query) ?>" placeholder="Movie or series…" autofocus>
            <label>Content type</label>
            <div class="search-types">
                <label><input type="radio" name="type" value="all" <?= $type === 'all' ? 'checked' : '' ?>><span>All</span></label>
                <label><input type="radio" name="type" value="movie" <?= $type === 'movie' ? 'checked' : '' ?>><span>Movies</span></label>
                <label><input type="radio" name="type" value="tv" <?= $type === 'tv' ? 'checked' : '' ?>><span>Series</span></label>
            </div>
            <button class="button primary" type="submit">Search catalog</button>
        </form>
    </aside>
    <section class="search-results" style="--search-bg:url('<?= htmlspecialchars(($result['items'][0]['backdrop'] ?? '') ?: ($result['items'][0]['poster'] ?? '')) ?>')">
        <div class="search-result-head">
            <span class="eyebrow"><?= $query !== '' ? number_format($result['total_results']) . ' results' : 'The catalog is waiting' ?></span>
            <h2><?= $query !== '' ? 'Results for “' . htmlspecialchars($query) . '”' : 'Start typing on the left.' ?></h2>
        </div>
        <div class="media-grid search-grid">
            <?php foreach ($result['items'] ?? [] as $item) echo steamr_card($item); ?>
        </div>
        <?php if ($query !== '' && empty($result['items'])): ?><div class="empty-state">No matching titles found.</div><?php endif; ?>
        <?php if ($query !== '' && $result['total_pages'] > 1): ?>
            <nav class="pagination">
                <?php if ($result['page'] > 1): ?><a href="?<?= http_build_query(['q' => $query, 'type' => $type, 'page' => $result['page'] - 1]) ?>">← Previous</a><?php else: ?><span class="disabled">← Previous</span><?php endif; ?>
                <span>Page <strong><?= $result['page'] ?></strong> / <?= $result['total_pages'] ?></span>
                <?php if ($result['page'] < $result['total_pages']): ?><a href="?<?= http_build_query(['q' => $query, 'type' => $type, 'page' => $result['page'] + 1]) ?>">Next →</a><?php else: ?><span class="disabled">Next →</span><?php endif; ?>
            </nav>
        <?php endif; ?>
    </section>
</main>
<script src="assets/js/app.js"></script>
</body>
</html>
