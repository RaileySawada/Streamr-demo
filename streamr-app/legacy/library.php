<?php

declare(strict_types=1);

require_once __DIR__ . '/lib/tmdb.php';
require_once __DIR__ . '/lib/view.php';
$libraryBanners = steamr_is_configured()
    ? array_slice(steamr_media_list('trending/movie/week', 'movie'), 0, 5)
    : [];
echo steamr_head('My Library — Streamr');
?>
<body>
<?= steamr_header('library') ?>
<main class="library-main">
    <section class="page-banner library-hero banner-slider" data-banner-slider>
        <div class="banner-slides">
            <?php foreach ($libraryBanners as $index => $banner): ?>
                <article class="banner-slide <?= $index === 0 ? 'active' : '' ?>" style="--banner-image:url('<?= htmlspecialchars($banner['backdrop'] ?: $banner['poster']) ?>')">
                    <div class="banner-copy">
                        <span class="eyebrow">Your personal space</span>
                        <h1>My Library</h1>
                        <p>Continue where you stopped or revisit the stories you finished.</p>
                    </div>
                </article>
            <?php endforeach; ?>
            <?php if (!$libraryBanners): ?>
                <article class="banner-slide banner-empty active"><div class="banner-copy"><span class="eyebrow">Your personal space</span><h1>My Library</h1><p>Continue where you stopped or revisit the stories you finished.</p></div></article>
            <?php endif; ?>
        </div>
        <?php if (count($libraryBanners) > 1): ?>
            <button class="banner-arrow banner-prev" type="button" data-banner-prev aria-label="Previous banner">←</button>
            <button class="banner-arrow banner-next" type="button" data-banner-next aria-label="Next banner">→</button>
            <div class="banner-dots">
                <?php foreach ($libraryBanners as $index => $banner): ?><button class="<?= $index === 0 ? 'active' : '' ?>" type="button" data-banner-dot="<?= $index ?>" aria-label="Show banner <?= $index + 1 ?>"></button><?php endforeach; ?>
            </div>
        <?php endif; ?>
    </section>
    <section class="library-tabs">
        <button class="active" type="button" data-library-tab="watching">Continue Watching</button>
        <button type="button" data-library-tab="finished">Finished</button>
    </section>
    <section class="library-content">
        <div class="library-grid" id="libraryGrid"></div>
        <div class="empty-state" id="libraryEmpty">Your library is empty.</div>
    </section>
</main>
<script src="assets/js/app.js"></script>
<script src="assets/js/library.js"></script>
</body>
</html>
