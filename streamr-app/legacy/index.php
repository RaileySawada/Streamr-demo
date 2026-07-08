<?php

declare(strict_types=1);

require_once __DIR__ . '/lib/tmdb.php';
require_once __DIR__ . '/lib/view.php';

$rows = steamr_is_configured() ? steamr_home_rows() : [];
$featured = $rows['trending'][0] ?? null;
$rowDefinitions = [
    'trending' => ['Trending Now', 'What everyone is watching'],
    'new_movies' => ['New Movies', 'Fresh arrivals for movie night'],
    'popular_series' => ['Popular Series', 'Stories worth another episode'],
    'top_movies' => ['Critically Acclaimed', 'The highest-rated films'],
    'on_air' => ['Series On Air', 'New episodes are arriving'],
];

echo steamr_head('Streamr — Movies & Series');
?>
<body>
<?= steamr_header('home') ?>
<main>
    <?php if (!steamr_is_configured()): ?>
        <section class="setup">
            <span class="eyebrow">One-time setup</span>
            <h1>Connect the catalog.</h1>
            <p>Add your TMDB credential to <code>.env</code> or <code>config.php</code>, then refresh.</p>
        </section>
    <?php elseif (!$featured): ?>
        <section class="setup"><span class="eyebrow">Catalog error</span><h1>Nothing loaded.</h1><p>Please try again shortly.</p></section>
    <?php else: ?>
        <section class="home-hero" style="--hero-image:url('<?= htmlspecialchars($featured['backdrop'] ?: $featured['poster']) ?>')">
            <div class="home-hero-content">
                <span class="eyebrow">Featured tonight</span>
                <h1><?= htmlspecialchars($featured['title']) ?></h1>
                <div class="media-meta">
                    <strong>★ <?= $featured['rating'] ?></strong>
                    <span><?= $featured['year'] ?></span>
                    <span><?= $featured['type'] === 'tv' ? 'Series' : 'Movie' ?></span>
                </div>
                <p><?= htmlspecialchars($featured['overview'] ?: 'Your next story is ready to begin.') ?></p>
                <div class="hero-actions">
                    <a class="button primary" href="<?= htmlspecialchars(steamr_watch_url($featured)) ?>">
                        <svg viewBox="0 0 24 24"><path d="m8 5 11 7-11 7z"></path></svg> Play
                    </a>
                    <a class="button glass" href="<?= htmlspecialchars(steamr_watch_url($featured)) ?>">More info</a>
                </div>
            </div>
            <div class="hero-fade"></div>
        </section>

        <section class="netflix-rows">
            <?php foreach ($rowDefinitions as $key => [$heading, $subheading]): ?>
                <?php if (empty($rows[$key])) continue; ?>
                <section class="media-row">
                    <div class="row-heading">
                        <div><span class="eyebrow"><?= $subheading ?></span><h2><?= $heading ?></h2></div>
                    </div>
                    <div class="row-carousel">
                        <button class="row-arrow row-arrow-prev" type="button" data-row-prev="<?= $key ?>" aria-label="Scroll <?= htmlspecialchars($heading) ?> left">
                            <svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"></path></svg>
                        </button>
                        <div class="row-track" id="row-<?= $key ?>">
                            <?php foreach ($rows[$key] as $item) echo steamr_card($item, 'row-card'); ?>
                            <?php if ($key === 'new_movies' || $key === 'popular_series'): ?>
                                <?php $moreType = $key === 'new_movies' ? 'movie' : 'tv'; ?>
                                <a class="media-card row-card more-card" href="browse.php?type=<?= $moreType ?>">
                                    <div class="card-poster">
                                        <span class="more-card-art">
                                            <i>→</i>
                                            <b>More</b>
                                            <small><?= $moreType === 'tv' ? 'Explore all series' : 'Explore all movies' ?></small>
                                        </span>
                                    </div>
                                    <h3>Browse all</h3>
                                    <p><span>Full catalog</span><span><?= $moreType === 'tv' ? 'Series' : 'Movies' ?></span></p>
                                </a>
                            <?php endif; ?>
                        </div>
                        <button class="row-arrow row-arrow-next" type="button" data-row-next="<?= $key ?>" aria-label="Scroll <?= htmlspecialchars($heading) ?> right">
                            <svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"></path></svg>
                        </button>
                    </div>
                </section>
            <?php endforeach; ?>
        </section>
    <?php endif; ?>
</main>
<footer><a class="logo small" href="index.php"><span><i></i><i></i><i></i></span>streamr</a><p>Your next story, one click away.</p></footer>
<script src="assets/js/app.js"></script>
</body>
</html>
