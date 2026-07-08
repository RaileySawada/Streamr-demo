<?php

declare(strict_types=1);

require_once __DIR__ . '/lib/tmdb.php';
require_once __DIR__ . '/lib/view.php';

$type = ($_GET['type'] ?? 'movie') === 'tv' ? 'tv' : 'movie';
$currentYear = (int) date('Y');
$year = max(1874, min($currentYear, (int) ($_GET['year'] ?? $currentYear)));
$page = max(1, (int) ($_GET['page'] ?? 1));
$catalog = steamr_catalog($type, $year, $page);
$items = $catalog['items'] ?? [];
$bannerItems = array_slice(array_values(array_filter(
    $items,
    static fn(array $item): bool => ($item['backdrop'] ?? '') !== '' || ($item['poster'] ?? '') !== ''
)), 0, 5);
$label = $type === 'tv' ? 'Series' : 'Movies';

function steamr_browse_url(string $type, int $year, int $page): string
{
    return '?' . http_build_query(['type' => $type, 'year' => $year, 'page' => $page]) . '#catalog';
}

echo steamr_head("{$label} — Streamr");
?>
<body>
<?= steamr_header($type === 'tv' ? 'series' : 'movies') ?>
<main class="browse-main">
    <section class="page-banner banner-slider" data-banner-slider>
        <div class="banner-slides">
            <?php foreach ($bannerItems as $index => $banner): ?>
                <article class="banner-slide <?= $index === 0 ? 'active' : '' ?>" style="--banner-image:url('<?= htmlspecialchars($banner['backdrop'] ?: $banner['poster']) ?>')">
                    <div class="banner-copy">
                        <span class="eyebrow">The complete <?= strtolower($label) ?> archive</span>
                        <h1><?= htmlspecialchars($banner['title']) ?></h1>
                        <div class="media-meta">
                            <strong>★ <?= $banner['rating'] ?></strong>
                            <span><?= $banner['year'] ?></span>
                            <span><?= $label ?></span>
                        </div>
                        <p><?= htmlspecialchars($banner['overview'] ?: "Browse {$label} from the newest releases to timeless favorites.") ?></p>
                        <a class="button primary compact" href="<?= htmlspecialchars(steamr_watch_url($banner)) ?>">Watch now</a>
                    </div>
                </article>
            <?php endforeach; ?>
            <?php if (!$bannerItems): ?>
                <article class="banner-slide banner-empty active">
                    <div class="banner-copy"><span class="eyebrow">The complete archive</span><h1><?= $label ?></h1><p>From <?= date('Y') ?> to the classics, ordered newest first.</p></div>
                </article>
            <?php endif; ?>
        </div>
        <?php if (count($bannerItems) > 1): ?>
            <button class="banner-arrow banner-prev" type="button" data-banner-prev aria-label="Previous banner">←</button>
            <button class="banner-arrow banner-next" type="button" data-banner-next aria-label="Next banner">→</button>
            <div class="banner-dots">
                <?php foreach ($bannerItems as $index => $banner): ?><button class="<?= $index === 0 ? 'active' : '' ?>" type="button" data-banner-dot="<?= $index ?>" aria-label="Show banner <?= $index + 1 ?>"></button><?php endforeach; ?>
            </div>
        <?php endif; ?>
        <div class="banner-switch type-switch">
            <a class="<?= $type === 'movie' ? 'active' : '' ?>" href="?type=movie&amp;year=<?= $currentYear ?>">Movies</a>
            <a class="<?= $type === 'tv' ? 'active' : '' ?>" href="?type=tv&amp;year=<?= $currentYear ?>">Series</a>
        </div>
    </section>

    <?php if ($catalog): ?>
        <section class="catalog-section" id="catalog">
            <div class="section-heading">
                <div><span class="eyebrow">Newest to oldest</span><h2><?= $label ?> from <?= $year ?></h2><p><?= number_format($catalog['total_results']) ?> titles</p></div>
                <form class="year-picker" method="get">
                    <input type="hidden" name="type" value="<?= $type ?>">
                    <label for="year">Release year</label>
                    <select id="year" name="year" onchange="this.form.submit()">
                        <?php for ($optionYear = $currentYear; $optionYear >= 1874; $optionYear--): ?>
                            <option value="<?= $optionYear ?>" <?= $year === $optionYear ? 'selected' : '' ?>><?= $optionYear ?></option>
                        <?php endfor; ?>
                    </select>
                </form>
            </div>
            <div class="media-grid">
                <?php foreach ($items as $item) echo steamr_card($item); ?>
            </div>
            <?php if (!$items): ?><div class="empty-state">No titles are available on this page.</div><?php endif; ?>

            <?php
            $prevYear = $year;
            $prevPage = $catalog['page'] - 1;
            if ($prevPage < 1 && $year < $currentYear) { $prevYear++; $prevPage = 1; }
            $nextYear = $year;
            $nextPage = $catalog['page'] + 1;
            if ($nextPage > $catalog['total_pages'] && $year > 1874) { $nextYear--; $nextPage = 1; }
            ?>
            <nav class="pagination">
                <?php if ($catalog['page'] > 1 || $year < $currentYear): ?><a href="<?= steamr_browse_url($type, $prevYear, $prevPage) ?>">← Newer</a><?php else: ?><span class="disabled">← Newer</span><?php endif; ?>
                <span><?= $year ?> · Page <strong><?= $catalog['page'] ?></strong> / <?= $catalog['total_pages'] ?></span>
                <?php if ($catalog['page'] < $catalog['total_pages'] || $year > 1874): ?><a href="<?= steamr_browse_url($type, $nextYear, $nextPage) ?>">Older →</a><?php else: ?><span class="disabled">Older →</span><?php endif; ?>
            </nav>
        </section>
    <?php else: ?>
        <section class="setup"><h1>Catalog unavailable.</h1></section>
    <?php endif; ?>
</main>
<script src="assets/js/app.js"></script>
</body>
</html>
