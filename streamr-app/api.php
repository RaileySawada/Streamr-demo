<?php

declare(strict_types=1);

require_once __DIR__ . '/lib/tmdb.php';

function steamr_json(array $payload, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, private');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function steamr_api_type(mixed $value, bool $allowAll = false): string
{
    $allowed = $allowAll ? ['all', 'movie', 'tv'] : ['movie', 'tv'];
    $value = (string) $value;
    return in_array($value, $allowed, true) ? $value : ($allowAll ? 'all' : 'movie');
}

function steamr_detail_payload(array $details, string $type): array
{
    $runtime = $type === 'movie'
        ? (int) ($details['runtime'] ?? 0)
        : (int) (($details['episode_run_time'][0] ?? 0));
    $date = steamr_detail_date($details, $type);

    return [
        'id' => (int) ($details['id'] ?? 0),
        'type' => $type,
        'title' => steamr_detail_title($details, $type),
        'overview' => (string) ($details['overview'] ?? ''),
        'tagline' => (string) ($details['tagline'] ?? ''),
        'year' => $date !== '' ? substr($date, 0, 4) : 'TBA',
        'rating' => number_format((float) ($details['vote_average'] ?? 0), 1),
        'runtime' => $runtime,
        'duration' => ($runtime > 0 ? $runtime : ($type === 'tv' ? 45 : 100)) * 60,
        'genres' => steamr_genres($details),
        'poster' => steamr_image($details['poster_path'] ?? $details['backdrop_path'] ?? null),
        'backdrop' => steamr_image($details['backdrop_path'] ?? $details['poster_path'] ?? null, 'original'),
        'number_of_seasons' => max(1, (int) ($details['number_of_seasons'] ?? 1)),
        'trailer' => steamr_trailer_payload($details),
    ];
}

function steamr_trailer_payload(array $details): ?array
{
    $videos = $details['videos']['results'] ?? [];
    if (!is_array($videos)) {
        return null;
    }

    $preferred = null;
    foreach ($videos as $video) {
        if (!is_array($video) || ($video['site'] ?? '') !== 'YouTube' || empty($video['key'])) {
            continue;
        }
        $type = strtolower((string) ($video['type'] ?? ''));
        if ($type === 'trailer') {
            $preferred = $video;
            break;
        }
        $preferred ??= $video;
    }

    if ($preferred === null) {
        return null;
    }

    return [
        'name' => (string) ($preferred['name'] ?? 'Trailer'),
        'key' => (string) $preferred['key'],
        'url' => 'https://www.youtube.com/watch?v=' . rawurlencode((string) $preferred['key']),
        'embed' => 'https://www.youtube-nocookie.com/embed/' . rawurlencode((string) $preferred['key']),
    ];
}

$route = trim((string) ($_GET['route'] ?? ''), '/');

if (!steamr_is_configured()) {
    steamr_json(['error' => 'TMDB is not configured.'], 503);
}

switch ($route) {
    case 'health':
        steamr_json(['ok' => true]);

    case 'home':
        $rows = steamr_home_rows();
        steamr_json([
            'featured' => $rows['trending'][0] ?? $rows['new_movies'][0] ?? null,
            'rows' => $rows,
        ]);

    case 'catalog':
        $requestedType = (string) ($_GET['type'] ?? 'movie');
        $type = $requestedType === 'anime' ? 'anime' : steamr_api_type($requestedType);
        $minimumYear = $type === 'anime' ? 1917 : 1874;
        $year = max($minimumYear, min((int) date('Y'), (int) ($_GET['year'] ?? date('Y'))));
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $catalog = $type === 'anime'
            ? steamr_anime_catalog($year, $page)
            : steamr_catalog($type, $year, $page);
        $catalog !== null
            ? steamr_json($catalog)
            : steamr_json(['error' => 'Catalog unavailable.'], 502);

    case 'search':
        $query = trim((string) ($_GET['q'] ?? ''));
        $type = steamr_api_type($_GET['type'] ?? 'all', true);
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $result = steamr_search($query, $type, $page);
        $result !== null
            ? steamr_json($result)
            : steamr_json(['error' => 'Search unavailable.'], 502);

    case 'details':
        $id = max(1, (int) ($_GET['id'] ?? 0));
        $type = steamr_api_type($_GET['type'] ?? 'movie');
        $details = steamr_media_details($id, $type);
        if ($details === null) {
            steamr_json(['error' => 'Title not found.'], 404);
        }
        steamr_json(steamr_detail_payload($details, $type));

    case 'season':
        $id = max(1, (int) ($_GET['id'] ?? 0));
        $season = max(1, (int) ($_GET['season'] ?? 1));
        $data = steamr_season_details($id, $season);
        if ($data === null) {
            steamr_json(['error' => 'Season unavailable.'], 404);
        }
        $episodes = array_map(static function (array $episode): array {
            return [
                'number' => (int) ($episode['episode_number'] ?? 1),
                'name' => (string) ($episode['name'] ?? 'Untitled'),
                'overview' => (string) ($episode['overview'] ?? ''),
                'thumbnail' => steamr_image($episode['still_path'] ?? null, 'w500'),
                'air_date' => (string) ($episode['air_date'] ?? ''),
            ];
        }, $data['episodes'] ?? []);
        steamr_json([
            'season' => $season,
            'name' => (string) ($data['name'] ?? "Season {$season}"),
            'episodes' => $episodes,
        ]);

    default:
        steamr_json(['error' => 'API route not found.'], 404);
}
