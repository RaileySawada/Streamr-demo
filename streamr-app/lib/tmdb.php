<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/vendor/autoload.php';

use GuzzleHttp\Client;
use GuzzleHttp\Exception\GuzzleException;
use Composer\CaBundle\CaBundle;

function steamr_tmdb_credentials(): array
{
    $envFile = dirname(__DIR__) . '/.env';
    $dotenv = is_file($envFile) ? (@parse_ini_file($envFile, false, INI_SCANNER_RAW) ?: []) : [];

    return [
        'api_key' => trim((string) (
            getenv('TMDB_API_KEY')
            ?: getenv('TMDB_KEY')
            ?: ($dotenv['TMDB_API_KEY'] ?? $dotenv['TMDB_KEY'] ?? '')
        )),
        'token' => trim((string) (
            getenv('TMDB_BEARER_TOKEN')
            ?: getenv('READ_ACCESS_TOKEN')
            ?: ($dotenv['TMDB_BEARER_TOKEN'] ?? $dotenv['READ_ACCESS_TOKEN'] ?? '')
        )),
    ];
}

function steamr_is_configured(): bool
{
    $credentials = steamr_tmdb_credentials();
    return $credentials['api_key'] !== '' || $credentials['token'] !== '';
}

function steamr_cache_path(string $key): string
{
    return dirname(__DIR__) . '/cache/' . preg_replace('/[^a-zA-Z0-9_-]/', '-', $key) . '.json';
}

function steamr_cache_read(string $key, int $ttl = 21600): ?array
{
    $file = steamr_cache_path($key);
    if (!is_file($file) || filemtime($file) < time() - $ttl) {
        return null;
    }

    $data = json_decode((string) file_get_contents($file), true);
    return is_array($data) ? $data : null;
}

function steamr_cache_write(string $key, array $data): void
{
    $directory = dirname(steamr_cache_path($key));
    if (!is_dir($directory)) {
        @mkdir($directory, 0775, true);
    }

    @file_put_contents(
        steamr_cache_path($key),
        json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        LOCK_EX
    );
}

function steamr_tmdb_request(string $path, array $query = [], int $cacheTtl = 21600): ?array
{
    if (!steamr_is_configured()) {
        return null;
    }

    $credentials = steamr_tmdb_credentials();
    $query['language'] = $query['language'] ?? 'en-US';
    if ($credentials['api_key'] !== '') {
        $query['api_key'] = $credentials['api_key'];
    }

    $cacheKey = 'tmdb-' . sha1($path . '?' . http_build_query($query));
    $cached = steamr_cache_read($cacheKey, $cacheTtl);
    if ($cached !== null) {
        return $cached;
    }

    $headers = ['Accept' => 'application/json'];
    if ($credentials['token'] !== '') {
        $headers['Authorization'] = 'Bearer ' . $credentials['token'];
    }

    static $client;
    $client ??= new Client([
        'base_uri' => 'https://api.themoviedb.org/3/',
        'connect_timeout' => 5,
        'timeout' => 15,
        'http_errors' => false,
        'verify' => CaBundle::getSystemCaRootBundlePath(),
        'headers' => [
            'User-Agent' => 'Streamr/2.0',
        ],
    ]);

    try {
        $response = $client->request('GET', ltrim($path, '/'), [
            'headers' => $headers,
            'query' => $query,
        ]);
    } catch (GuzzleException) {
        return null;
    }

    $status = $response->getStatusCode();
    if ($status < 200 || $status >= 300) {
        return null;
    }

    $body = (string) $response->getBody();
    $data = json_decode($body, true);
    if (!is_array($data)) {
        return null;
    }

    steamr_cache_write($cacheKey, $data);
    return $data;
}

function steamr_image(?string $path, string $size = 'w500'): string
{
    return $path ? "https://image.tmdb.org/t/p/{$size}{$path}" : '';
}

function steamr_media_card(array $item, string $type): array
{
    $type = $type === 'tv' ? 'tv' : 'movie';
    $posterPath = $item['poster_path'] ?? null;
    $backdropPath = $item['backdrop_path'] ?? null;
    $releaseDate = (string) ($type === 'tv'
        ? ($item['first_air_date'] ?? '')
        : ($item['release_date'] ?? ''));

    return [
        'id' => (int) ($item['id'] ?? 0),
        'type' => $type,
        'title' => trim((string) ($type === 'tv'
            ? ($item['name'] ?? $item['original_name'] ?? 'Untitled')
            : ($item['title'] ?? $item['original_title'] ?? 'Untitled'))),
        'overview' => trim((string) ($item['overview'] ?? '')),
        'release_date' => $releaseDate,
        'year' => $releaseDate !== '' ? substr($releaseDate, 0, 4) : 'TBA',
        'rating' => number_format((float) ($item['vote_average'] ?? 0), 1),
        'poster' => steamr_image($posterPath ?: $backdropPath),
        'backdrop' => steamr_image($backdropPath ?: $posterPath, 'original'),
        'popularity' => (float) ($item['popularity'] ?? 0),
    ];
}

function steamr_cards(array $results, string $type): array
{
    return array_values(array_filter(
        array_map(static fn(array $item): array => steamr_media_card($item, $type), $results),
        static fn(array $item): bool => $item['id'] > 0
    ));
}

function steamr_catalog(string $type, int $year, int $page = 1): ?array
{
    $type = $type === 'tv' ? 'tv' : 'movie';
    $currentYear = (int) date('Y');
    $year = max(1874, min($currentYear, $year));
    $page = max(1, min(500, $page));

    $dateField = $type === 'tv' ? 'first_air_date_year' : 'primary_release_year';
    $sortField = $type === 'tv' ? 'first_air_date.desc' : 'primary_release_date.desc';
    $query = [
        $dateField => $year,
        'sort_by' => $sortField,
        'include_adult' => 'false',
        'page' => $page,
    ];
    if ($type === 'movie') {
        $query['include_video'] = 'false';
    }

    $data = steamr_tmdb_request("discover/{$type}", $query);

    if ($data === null) {
        return null;
    }

    return [
        'items' => steamr_cards($data['results'] ?? [], $type),
        'type' => $type,
        'year' => $year,
        'page' => (int) ($data['page'] ?? $page),
        'total_pages' => min(500, max(1, (int) ($data['total_pages'] ?? 1))),
        'total_results' => (int) ($data['total_results'] ?? 0),
    ];
}

function steamr_anime_catalog(int $year, int $page = 1): ?array
{
    $currentYear = (int) date('Y');
    $year = max(1917, min($currentYear, $year));
    $page = max(1, min(500, $page));
    $data = steamr_tmdb_request('discover/tv', [
        'first_air_date_year' => $year,
        'sort_by' => 'first_air_date.desc',
        'include_adult' => 'false',
        'with_genres' => '16',
        'with_origin_country' => 'JP',
        'with_original_language' => 'ja',
        'page' => $page,
    ]);

    if ($data === null) {
        return null;
    }

    return [
        'items' => steamr_cards($data['results'] ?? [], 'tv'),
        'type' => 'anime',
        'year' => $year,
        'page' => (int) ($data['page'] ?? $page),
        'total_pages' => min(500, max(1, (int) ($data['total_pages'] ?? 1))),
        'total_results' => (int) ($data['total_results'] ?? 0),
    ];
}

function steamr_anime_list(int $page = 1): array
{
    $data = steamr_tmdb_request('discover/tv', [
        'sort_by' => 'popularity.desc',
        'include_adult' => 'false',
        'with_genres' => '16',
        'with_origin_country' => 'JP',
        'with_original_language' => 'ja',
        'page' => max(1, $page),
    ], 7200);

    return $data ? steamr_cards($data['results'] ?? [], 'tv') : [];
}

function steamr_movie_catalog(int $year, int $page = 1, string $query = ''): ?array
{
    if ($query !== '') {
        $result = steamr_search($query, 'movie', $page);
        if ($result === null) {
            return null;
        }
        return [
            'movies' => $result['items'],
            'year' => $year,
            'page' => $result['page'],
            'total_pages' => $result['total_pages'],
            'total_results' => $result['total_results'],
            'query' => $query,
        ];
    }

    $result = steamr_catalog('movie', $year, $page);
    if ($result === null) {
        return null;
    }
    return [
        'movies' => $result['items'],
        'year' => $result['year'],
        'page' => $result['page'],
        'total_pages' => $result['total_pages'],
        'total_results' => $result['total_results'],
        'query' => '',
    ];
}

function steamr_search(string $query, string $type = 'all', int $page = 1): ?array
{
    $query = trim($query);
    $type = in_array($type, ['movie', 'tv'], true) ? $type : 'all';
    $page = max(1, min(500, $page));
    if ($query === '') {
        return [
            'items' => [],
            'page' => 1,
            'total_pages' => 1,
            'total_results' => 0,
            'type' => $type,
        ];
    }

    $endpoint = $type === 'all' ? 'search/multi' : "search/{$type}";
    $data = steamr_tmdb_request($endpoint, [
        'query' => $query,
        'page' => $page,
        'include_adult' => 'false',
    ], 3600);
    if ($data === null) {
        return null;
    }

    $items = [];
    foreach ($data['results'] ?? [] as $item) {
        $itemType = $type === 'all' ? ($item['media_type'] ?? '') : $type;
        if (!in_array($itemType, ['movie', 'tv'], true)) {
            continue;
        }
        $card = steamr_media_card($item, $itemType);
        if ($card['id'] > 0) {
            $items[] = $card;
        }
    }

    return [
        'items' => $items,
        'page' => (int) ($data['page'] ?? $page),
        'total_pages' => min(500, max(1, (int) ($data['total_pages'] ?? 1))),
        'total_results' => (int) ($data['total_results'] ?? count($items)),
        'type' => $type,
    ];
}

function steamr_media_list(string $endpoint, string $type, int $page = 1): array
{
    $data = steamr_tmdb_request($endpoint, ['page' => max(1, $page)], 7200);
    return $data ? steamr_cards($data['results'] ?? [], $type) : [];
}

function steamr_home_rows(): array
{
    return [
        'trending' => steamr_media_list('trending/movie/week', 'movie'),
        'new_movies' => steamr_media_list('movie/now_playing', 'movie'),
        'popular_series' => steamr_media_list('tv/popular', 'tv'),
        'popular_anime' => steamr_anime_list(),
        'top_movies' => steamr_media_list('movie/top_rated', 'movie'),
        'on_air' => steamr_media_list('tv/on_the_air', 'tv'),
    ];
}

function steamr_media_details(int $id, string $type): ?array
{
    $type = $type === 'tv' ? 'tv' : 'movie';
    return steamr_tmdb_request("{$type}/{$id}", [
        'append_to_response' => 'credits,videos,content_ratings,release_dates',
    ]);
}

function steamr_movie_details(int $id): ?array
{
    return steamr_media_details($id, 'movie');
}

function steamr_season_details(int $id, int $season): ?array
{
    return steamr_tmdb_request("tv/{$id}/season/" . max(1, $season), [], 21600);
}

function steamr_detail_title(array $item, string $type): string
{
    return (string) ($type === 'tv' ? ($item['name'] ?? '') : ($item['title'] ?? ''));
}

function steamr_detail_date(array $item, string $type): string
{
    return (string) ($type === 'tv' ? ($item['first_air_date'] ?? '') : ($item['release_date'] ?? ''));
}

function steamr_genres(array $movie): string
{
    return implode(' · ', array_map(
        static fn(array $genre): string => (string) ($genre['name'] ?? ''),
        array_slice($movie['genres'] ?? [], 0, 3)
    ));
}
