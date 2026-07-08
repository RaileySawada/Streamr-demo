<?php

declare(strict_types=1);

require_once __DIR__ . '/lib/tmdb.php';
require_once __DIR__ . '/lib/view.php';

$id = max(1, (int) ($_GET['id'] ?? 0));
$type = ($_GET['type'] ?? 'movie') === 'tv' ? 'tv' : 'movie';
$season = max(1, (int) ($_GET['season'] ?? 1));
$episode = max(1, (int) ($_GET['episode'] ?? 1));
$details = steamr_media_details($id, $type);
$seasonDetails = $type === 'tv' && $details ? steamr_season_details($id, $season) : null;

if (!$details) {
    http_response_code(404);
}

$title = $details ? steamr_detail_title($details, $type) : 'Title unavailable';
$date = $details ? steamr_detail_date($details, $type) : '';
$year = $date !== '' ? substr($date, 0, 4) : 'TBA';
$runtime = $type === 'movie'
    ? (int) ($details['runtime'] ?? 0)
    : (int) (($details['episode_run_time'][0] ?? 0));
$genres = $details ? steamr_genres($details) : '';
$backdrop = steamr_image($details['backdrop_path'] ?? null, 'original');
$poster = steamr_image($details['poster_path'] ?? null);
$numberOfSeasons = max(1, (int) ($details['number_of_seasons'] ?? 1));
$episodes = $seasonDetails['episodes'] ?? [];
$episode = min($episode, max(1, count($episodes)));
$selectedEpisodeName = '';
foreach ($episodes as $episodeData) {
    if ((int) ($episodeData['episode_number'] ?? 0) === $episode) {
        $selectedEpisodeName = (string) ($episodeData['name'] ?? '');
        break;
    }
}

$mediaState = [
    'id' => $id,
    'type' => $type,
    'title' => $title,
    'year' => $year,
    'rating' => number_format((float) ($details['vote_average'] ?? 0), 1),
    'poster' => $poster,
    'backdrop' => $backdrop,
    'overview' => (string) ($details['overview'] ?? ''),
    'season' => $season,
    'episode' => $episode,
    'duration' => ($runtime > 0 ? $runtime : ($type === 'tv' ? 45 : 100)) * 60,
];

echo steamr_head("{$title} — Streamr");
?>
<body class="watch-page" style="--watch-backdrop:url('<?= htmlspecialchars($backdrop ?: $poster) ?>')">
    <header class="header watch-header">
        <a class="logo" href="index.php"><span><i></i><i></i><i></i></span>streamr</a>
        <span class="watch-ready"><i></i> Demo preview</span>
    </header>

    <?php if (!$details): ?>
        <main class="setup"><span class="eyebrow">Not found</span><h1>This title is unavailable.</h1><a class="button primary" href="index.php">Return home</a></main>
    <?php else: ?>
        <main class="watch-shell">
            <aside class="watch-info">
                <div class="watch-info-fixed">
                    <a class="back-link" href="javascript:history.back()">← Back to browse</a>
                    <span class="eyebrow">Catalog demo · <?= $type === 'tv' ? 'Series' : 'Movie' ?></span>
                </div>
                <div class="watch-info-scroll">
                    <h1><?= htmlspecialchars($title) ?></h1>
                    <div class="media-meta">
                        <strong>★ <?= number_format((float) ($details['vote_average'] ?? 0), 1) ?></strong>
                        <span><?= $year ?></span>
                        <?php if ($runtime): ?><span><?= $runtime ?> min</span><?php endif; ?>
                        <span><?= htmlspecialchars($genres) ?></span>
                    </div>
                    <?php if (!empty($details['tagline'])): ?><blockquote>“<?= htmlspecialchars((string) $details['tagline']) ?>”</blockquote><?php endif; ?>
                    <p class="synopsis"><?= htmlspecialchars((string) ($details['overview'] ?? 'No synopsis is currently available.')) ?></p>

                    <?php if ($type === 'tv'): ?>
                        <form class="episode-picker" id="episodePicker" method="get">
                            <input type="hidden" name="id" value="<?= $id ?>">
                            <input type="hidden" name="type" value="tv">
                            <div class="search-select" data-search-select data-submit-on-select>
                                <label for="seasonSearch">Season</label>
                                <input type="hidden" id="season" name="season" value="<?= $season ?>">
                                <div class="search-select-control">
                                    <input id="seasonSearch" type="text" value="Season <?= $season ?>" placeholder="Search season…" autocomplete="off" aria-expanded="false">
                                    <button type="button" tabindex="-1" aria-label="Open season options">⌄</button>
                                </div>
                                <div class="search-select-menu" role="listbox">
                                    <?php for ($option = 1; $option <= $numberOfSeasons; $option++): ?>
                                        <button type="button" data-value="<?= $option ?>" data-label="Season <?= $option ?>" class="<?= $option === $season ? 'selected' : '' ?>">Season <?= $option ?></button>
                                    <?php endfor; ?>
                                    <span class="search-select-empty">No season found.</span>
                                </div>
                            </div>
                            <div class="search-select" data-search-select>
                                <label for="episodeSearch">Episode</label>
                                <input type="hidden" id="episode" name="episode" value="<?= $episode ?>">
                                <div class="search-select-control">
                                    <input id="episodeSearch" type="text" value="Episode <?= $episode ?><?= $selectedEpisodeName !== '' ? ' — ' . htmlspecialchars($selectedEpisodeName) : '' ?>" placeholder="Search episode…" autocomplete="off" aria-expanded="false">
                                    <button type="button" tabindex="-1" aria-label="Open episode options">⌄</button>
                                </div>
                                <div class="search-select-menu" role="listbox">
                                    <?php foreach ($episodes as $episodeData): ?>
                                        <?php $number = (int) ($episodeData['episode_number'] ?? 1); ?>
                                        <?php $episodeLabel = 'Episode ' . $number . ' — ' . (string) ($episodeData['name'] ?? 'Untitled'); ?>
                                        <button type="button" data-value="<?= $number ?>" data-label="<?= htmlspecialchars($episodeLabel) ?>" class="<?= $number === $episode ? 'selected' : '' ?>"><?= htmlspecialchars($episodeLabel) ?></button>
                                    <?php endforeach; ?>
                                    <span class="search-select-empty">No episode found.</span>
                                </div>
                            </div>
                            <button class="button primary compact" type="submit">View episode</button>
                        </form>
                    <?php endif; ?>

                    <button class="finish-button" id="markFinished" type="button">Mark as finished</button>
                </div>
            </aside>

            <section class="player-stage" id="playerStage">
                <div class="player-toolbar">
                    <span>Demo artwork · <strong>Not yet implemented</strong></span>
                    <button id="fullscreenPlayer" type="button">
                        <svg viewBox="0 0 24 24"><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"></path></svg>
                        Full screen
                    </button>
                </div>
                <div class="player-canvas demo-canvas">
                    <?php if ($backdrop || $poster): ?>
                        <img src="<?= htmlspecialchars($backdrop ?: $poster) ?>" alt="<?= htmlspecialchars($title) ?> artwork">
                    <?php endif; ?>
                    <div class="demo-copy">
                        <span>Catalog demo</span>
                        <strong><?= htmlspecialchars($title) ?></strong>
                        <p>Playback is not yet implemented. This view shows catalog artwork and metadata.</p>
                    </div>
                </div>
            </section>
        </main>
    <?php endif; ?>
</body>
</html>
