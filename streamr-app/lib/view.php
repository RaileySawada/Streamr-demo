<?php

declare(strict_types=1);

function steamr_watch_url(array $item, array $extra = []): string
{
    return 'watch.php?' . http_build_query(array_merge([
        'id' => (int) $item['id'],
        'type' => $item['type'] === 'tv' ? 'tv' : 'movie',
    ], $extra));
}

function steamr_card(array $item, string $class = ''): string
{
    $title = htmlspecialchars((string) $item['title']);
    $poster = htmlspecialchars((string) $item['poster']);
    $type = $item['type'] === 'tv' ? 'Series' : 'Movie';
    $url = htmlspecialchars(steamr_watch_url($item));
    $className = trim('media-card ' . $class);
    $posterMarkup = $poster !== ''
        ? "<img src=\"{$poster}\" alt=\"{$title} poster\" loading=\"lazy\">"
        : "<span class=\"poster-fallback\"><b>streamr</b><small>{$title}</small></span>";

    return <<<HTML
    <a class="{$className}" href="{$url}">
        <div class="card-poster">
            {$posterMarkup}
            <span class="card-score">★ {$item['rating']}</span>
            <span class="card-play"><svg viewBox="0 0 24 24"><path d="m9 6 9 6-9 6z"></path></svg></span>
        </div>
        <h3>{$title}</h3>
        <p><span>{$item['year']}</span><span>{$type}</span></p>
    </a>
    HTML;
}

function steamr_header(string $active = ''): string
{
    $home = $active === 'home' ? 'active' : '';
    $movies = $active === 'movies' ? 'active' : '';
    $series = $active === 'series' ? 'active' : '';
    $library = $active === 'library' ? 'active' : '';

    return <<<HTML
    <header class="header">
        <a class="logo" href="index.php"><span><i></i><i></i><i></i></span>streamr</a>
        <nav>
            <a class="{$home}" href="index.php">Home</a>
            <a class="{$movies}" href="browse.php?type=movie">Movies</a>
            <a class="{$series}" href="browse.php?type=tv">Series</a>
            <a class="{$library}" href="library.php">My Library</a>
        </nav>
        <a class="header-search" href="search.php" aria-label="Search">
            <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-4-4"></path></svg>
        </a>
    </header>
    HTML;
}

function steamr_head(string $title): string
{
    $title = htmlspecialchars($title);
    return <<<HTML
    <!doctype html>
    <html lang="en">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="theme-color" content="#07090d">
        <title>{$title}</title>
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap" rel="stylesheet">
        <link rel="stylesheet" href="assets/css/app.css">
    </head>
    HTML;
}
