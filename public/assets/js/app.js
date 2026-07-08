(() => {
  const app = document.getElementById("app");
  const header = document.getElementById("siteHeader");
  const toast = document.getElementById("toast");
  const baseUrl = new URL(".", document.baseURI);
  const basePath = baseUrl.pathname;
  const libraryKey = "streamr-library-v1";
  const recentSearchKey = "streamr-recent-searches";
  const legacyLibraryKey = "steamr-library-v1";
  const legacyRecentSearchKey = "steamr-recent-searches";
  let cleanupTasks = [];
  let routeController = null;
  const previewCache = new Map();

  if (
    !localStorage.getItem(libraryKey) &&
    localStorage.getItem(legacyLibraryKey)
  ) {
    localStorage.setItem(libraryKey, localStorage.getItem(legacyLibraryKey));
  }
  if (
    !localStorage.getItem(recentSearchKey) &&
    localStorage.getItem(legacyRecentSearchKey)
  ) {
    localStorage.setItem(
      recentSearchKey,
      localStorage.getItem(legacyRecentSearchKey),
    );
  }

  const escapeHtml = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (character) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[character],
    );

  const api = async (route, params = {}) => {
    const url = new URL(`api/${route}`, baseUrl);
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "")
        url.searchParams.set(key, value);
    });
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: routeController?.signal,
    });
    const payload = await response
      .json()
      .catch(() => ({ error: "Invalid server response." }));
    if (!response.ok) throw new Error(payload.error || "Request failed.");
    return payload;
  };

  const urlFor = (route = "") => new URL(route.replace(/^\//, ""), baseUrl);
  const routeHref = (route = "") =>
    `${urlFor(route).pathname}${urlFor(route).search}`;
  const currentRoute = () => {
    const path = decodeURIComponent(location.pathname)
      .replace(basePath, "")
      .replace(/^\/|\/$/g, "");
    return path || "home";
  };
  const navigate = (route = "", { replace = false } = {}) => {
    const target = urlFor(route);
    history[replace ? "replaceState" : "pushState"](
      {},
      "",
      `${target.pathname}${target.search}`,
    );
    renderRoute();
  };
  const registerCleanup = (task) => cleanupTasks.push(task);
  const cleanup = () => {
    cleanupTasks.forEach((task) => {
      try {
        task();
      } catch {}
    });
    cleanupTasks = [];
  };
  const showToast = (message) => {
    toast.textContent = message;
    toast.classList.add("show");
    window.setTimeout(() => toast.classList.remove("show"), 2400);
  };
  const readStorage = (key, fallback = []) => {
    try {
      return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
    } catch {
      return fallback;
    }
  };
  const writeStorage = (key, value) =>
    localStorage.setItem(key, JSON.stringify(value));
  const isLibraryFinished = (item) =>
    item?.status === "finished" &&
    (item.type !== "tv" || item.seriesFinished === true);

  const icon = (name, extra = "") =>
    `<i class="fa-solid fa-${name} ${extra}" aria-hidden="true"></i>`;
  const artwork = (item, className = "") => {
    const image = item.poster || item.backdrop;
    return image
      ? `<img class="${className}" src="${escapeHtml(image)}" alt="${escapeHtml(item.title)}" loading="lazy">`
      : `<span class="art-fallback ${className}"><b>streamr</b><small>${escapeHtml(item.title)}</small></span>`;
  };
  const mediaUrl = (item, extra = {}) => {
    const params = new URLSearchParams({
      id: item.id,
      type: item.type,
      ...(item.category === "anime" || item.displayLabel === "Anime"
        ? { category: "anime" }
        : {}),
      ...extra,
    });
    return `watch?${params}`;
  };
  const mediaCard = (item) => `
        <a class="media-card" href="${escapeHtml(mediaUrl(item))}" data-link data-preview-card data-preview-id="${escapeHtml(item.id)}" data-preview-type="${escapeHtml(item.type)}">
            <div class="card-art">
                ${artwork(item)}
                <span class="score"><i class="fa-solid fa-star"></i> ${escapeHtml(item.rating)}</span>
                <span class="play-orb">${icon("image")}</span>
                <span class="card-preview" data-card-preview aria-hidden="true"></span>
            </div>
            <h3>${escapeHtml(item.title)}</h3>
            <p><span>${escapeHtml(item.year)}</span><span>${escapeHtml(item.displayLabel || (item.type === "tv" ? "Series" : "Movie"))}</span></p>
        </a>`;

  const initCardPreviews = (root = app) => {
    const cards = [...root.querySelectorAll("[data-preview-card]")];
    if (!cards.length) return;
    const timers = new Map();
    const previewUrl = (embed) => {
      const url = new URL(embed);
      url.searchParams.set("autoplay", "1");
      url.searchParams.set("mute", "0");
      url.searchParams.set("controls", "0");
      url.searchParams.set("disablekb", "1");
      url.searchParams.set("fs", "0");
      url.searchParams.set("iv_load_policy", "3");
      url.searchParams.set("modestbranding", "1");
      url.searchParams.set("playsinline", "1");
      url.searchParams.set("rel", "0");
      return url.toString();
    };
    const close = (card) => {
      clearTimeout(timers.get(card));
      timers.delete(card);
      card.classList.remove("previewing");
      card.style.removeProperty("--preview-height");
      const preview = card.querySelector("[data-card-preview]");
      if (preview) preview.innerHTML = "";
    };
    const open = (card) => {
      close(card);
      const timer = window.setTimeout(async () => {
        const id = card.dataset.previewId;
        const type = card.dataset.previewType === "tv" ? "tv" : "movie";
        const key = `${type}:${id}`;
        try {
          if (!previewCache.has(key))
            previewCache.set(key, api("details", { id, type }));
          const details = await previewCache.get(key);
          const image = details?.backdrop || details?.poster;
          const trailer = details?.trailer?.embed;
          if ((!trailer && !image) || !card.matches(":hover")) return;
          const preview = card.querySelector("[data-card-preview]");
          if (!preview) return;
          const art = card.querySelector(".card-art");
          if (art)
            card.style.setProperty("--preview-height", `${art.offsetHeight}px`);
          card.classList.add("previewing");
          preview.innerHTML = trailer
            ? `<iframe title="${escapeHtml(details.title)} trailer preview" src="${escapeHtml(previewUrl(trailer))}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerpolicy="origin"></iframe><i aria-hidden="true"></i><span>Trailer preview</span>`
            : `<img src="${escapeHtml(image)}" alt="" loading="lazy"><i aria-hidden="true"></i><span>Catalog preview</span>`;
        } catch {
          previewCache.delete(key);
        }
      }, 520);
      timers.set(card, timer);
    };
    cards.forEach((card) => {
      card.addEventListener("mouseenter", () => open(card));
      card.addEventListener("mouseleave", () => close(card));
      card.addEventListener("focusin", () => open(card));
      card.addEventListener("focusout", () => close(card));
    });
    registerCleanup(() => {
      cards.forEach(close);
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    });
  };

  const pageLoader = (label = "Loading") => {
    app.innerHTML = `<section class="route-loading"><span></span><p>${escapeHtml(label)}…</p></section>`;
  };
  const errorView = (error) => {
    app.innerHTML = `
            <section class="error-page">
                <span class="eyebrow">Something went sideways</span>
                <h1>We couldn’t load this page.</h1>
                <p>${escapeHtml(error.message || error)}</p>
                <button class="primary-button" type="button" data-retry>${icon("rotate-right")} Try again</button>
            </section>`;
    app.querySelector("[data-retry]")?.addEventListener("click", renderRoute);
  };

  const updateNavigation = (route) => {
    const active = route === "home" ? "home" : route.split("/")[0];
    document.body.dataset.route = active;
    document.querySelectorAll("[data-nav]").forEach((link) => {
      link.classList.toggle("active", link.dataset.nav === active);
    });
    header.classList.toggle("solid", route === "watch");
  };

  const initBanner = (root) => {
    const slides = [...root.querySelectorAll(".banner-slide")];
    const dots = [...root.querySelectorAll("[data-banner-dot]")];
    if (slides.length < 2) return;
    let index = 0;
    let timer;
    const show = (next) => {
      index = (next + slides.length) % slides.length;
      slides.forEach((slide, slideIndex) =>
        slide.classList.toggle("active", slideIndex === index),
      );
      dots.forEach((dot, dotIndex) =>
        dot.classList.toggle("active", dotIndex === index),
      );
    };
    const start = () => {
      clearInterval(timer);
      timer = setInterval(() => show(index + 1), 6500);
    };
    root.querySelector("[data-banner-prev]")?.addEventListener("click", () => {
      show(index - 1);
      start();
    });
    root.querySelector("[data-banner-next]")?.addEventListener("click", () => {
      show(index + 1);
      start();
    });
    dots.forEach((dot) =>
      dot.addEventListener("click", () => {
        show(Number(dot.dataset.bannerDot));
        start();
      }),
    );
    root.addEventListener("mouseenter", () => clearInterval(timer));
    root.addEventListener("mouseleave", start);
    start();
    registerCleanup(() => clearInterval(timer));
  };

  const bannerMarkup = (items, options = {}) => {
    const banners = items
      .filter((item) => item.backdrop || item.poster)
      .slice(0, 5);
    const fallbackTitle = options.title || "Streamr";
    return `
            <section class="page-banner ${escapeHtml(options.className || "")}" data-banner>
                <div class="banner-slides">
                    ${(banners.length
                      ? banners
                      : [
                          {
                            title: fallbackTitle,
                            overview: options.description || "",
                            year: "",
                            rating: "",
                            type: options.type || "movie",
                          },
                        ]
                    )
                      .map(
                        (item, index) => `
                        <article class="banner-slide ${index === 0 ? "active" : ""}" ${item.backdrop || item.poster ? `style="--banner:url('${escapeHtml(item.backdrop || item.poster)}')"` : ""}>
                            <div class="banner-content">
                                <span class="eyebrow">${escapeHtml(options.eyebrow || "Discover something new")}</span>
                                <h1>${escapeHtml(options.staticTitle || item.title || fallbackTitle)}</h1>
                                ${item.id && !options.hideMeta ? `<div class="meta"><strong><i class="fa-solid fa-star"></i> ${escapeHtml(item.rating)}</strong><span>${escapeHtml(item.year)}</span><span>${escapeHtml(options.itemLabel || (item.type === "tv" ? "Series" : "Movie"))}</span></div>` : ""}
                                <p>${escapeHtml(options.staticDescription ? options.description || "" : item.overview || options.description || "")}</p>
                                ${item.id && !options.hideAction ? `<a class="primary-button" href="${mediaUrl(item)}" data-link>${icon("circle-info")} View details</a>` : ""}
                            </div>
                        </article>`,
                      )
                      .join("")}
                </div>
                ${
                  banners.length > 1
                    ? `
                    <button class="banner-arrow previous" type="button" data-banner-prev aria-label="Previous banner">${icon("chevron-left")}</button>
                    <button class="banner-arrow next" type="button" data-banner-next aria-label="Next banner">${icon("chevron-right")}</button>
                    <div class="banner-dots">${banners.map((_, index) => `<button class="${index === 0 ? "active" : ""}" type="button" data-banner-dot="${index}" aria-label="Banner ${index + 1}"></button>`).join("")}</div>`
                    : ""
                }
                ${options.switcher ? `<div class="banner-switch">${options.switcher}</div>` : ""}
            </section>`;
  };

  const renderHome = async () => {
    pageLoader("Curating your home");
    const data = await api("home");
    const featured = data.featured;
    const definitions = [
      ["trending", "Trending Now", "What everyone is watching"],
      ["new_movies", "New Movies", "Fresh arrivals for movie night"],
      ["popular_series", "Popular Series", "Stories worth another episode"],
      ["popular_anime", "Popular Anime", "Animated worlds from Japan"],
      ["top_movies", "Critically Acclaimed", "The highest-rated films"],
      ["on_air", "Series On Air", "New episodes are arriving"],
    ];
    app.innerHTML = `
            <section class="home-hero" style="--hero:url('${escapeHtml(featured?.backdrop || featured?.poster || "")}')">
                <div class="hero-content">
                    <span class="eyebrow">Featured tonight</span>
                    <h1>${escapeHtml(featured?.title || "Your next story")}</h1>
                    <div class="meta"><strong><i class="fa-solid fa-star"></i> ${escapeHtml(featured?.rating || "—")}</strong><span>${escapeHtml(featured?.year || "")}</span><span>${featured?.type === "tv" ? "Series" : "Movie"}</span></div>
                    <p>${escapeHtml(featured?.overview || "Movies and series, ready when you are.")}</p>
                    ${featured ? `<div class="hero-actions"><a class="primary-button" href="${mediaUrl(featured)}" data-link>${icon("circle-info")} View details</a><a class="secondary-button" href="${mediaUrl(featured)}" data-link>${icon("image")} Preview art</a></div>` : ""}
                </div>
            </section>
            <section class="content-rows">
                ${definitions
                  .map(([key, title, eyebrow]) => {
                    const row = data.rows[key] || [];
                    if (!row.length) return "";
                    const more =
                      key === "new_movies"
                        ? `<a class="more-card" href="movies" data-link>${icon("arrow-right")}<b>More movies</b></a>`
                        : key === "popular_series"
                          ? `<a class="more-card" href="series" data-link>${icon("arrow-right")}<b>More series</b></a>`
                          : key === "popular_anime"
                            ? `<a class="more-card" href="anime" data-link>${icon("arrow-right")}<b>More anime</b></a>`
                            : "";
                    return `
                        <section class="media-row">
                            <div class="section-title"><div><span class="eyebrow">${eyebrow}</span><h2>${title}</h2></div></div>
                            <div class="row-frame">
                                <button class="row-arrow previous" type="button" data-row-prev>${icon("chevron-left")}</button>
                                <div class="row-track">${row.map((item) => mediaCard(key === "popular_anime" ? { ...item, category: "anime", displayLabel: "Anime" } : item)).join("")}${more}</div>
                                <button class="row-arrow next" type="button" data-row-next>${icon("chevron-right")}</button>
                            </div>
                        </section>`;
                  })
                  .join("")}
            </section>`;
    app.querySelectorAll(".row-frame").forEach((frame) => {
      const track = frame.querySelector(".row-track");
      const previous = frame.querySelector("[data-row-prev]");
      const next = frame.querySelector("[data-row-next]");
      const sync = () => {
        previous.classList.toggle("hidden", track.scrollLeft <= 4);
        next.classList.toggle(
          "hidden",
          track.scrollLeft >= track.scrollWidth - track.clientWidth - 4,
        );
      };
      previous.addEventListener("click", () =>
        track.scrollBy({ left: -track.clientWidth * 0.86, behavior: "smooth" }),
      );
      next.addEventListener("click", () =>
        track.scrollBy({ left: track.clientWidth * 0.86, behavior: "smooth" }),
      );
      track.addEventListener("scroll", sync, { passive: true });
      sync();
    });
  };

  const renderBrowse = async (type) => {
    const params = new URLSearchParams(location.search);
    const isAnime = type === "anime";
    const minimumYear = isAnime ? 1917 : 1874;
    const year = Math.max(
      minimumYear,
      Math.min(
        new Date().getFullYear(),
        Number(params.get("year")) || new Date().getFullYear(),
      ),
    );
    const page = Math.max(1, Number(params.get("page")) || 1);
    const label = isAnime ? "Anime" : type === "tv" ? "Series" : "Movies";
    pageLoader(`Loading ${label.toLowerCase()}`);
    const data = await api("catalog", { type, year, page });
    const switcher = `
            <a class="${type === "movie" ? "active" : ""}" href="movies" data-link>Movies</a>
            <a class="${type === "tv" ? "active" : ""}" href="series" data-link>Series</a>
            <a class="${isAnime ? "active" : ""}" href="anime" data-link>Anime</a>`;
    const newerYear =
      page > 1 ? year : Math.min(new Date().getFullYear(), year + 1);
    const newerPage = page > 1 ? page - 1 : 1;
    const olderYear =
      page < data.total_pages ? year : Math.max(minimumYear, year - 1);
    const olderPage = page < data.total_pages ? page + 1 : 1;
    const baseRoute = isAnime ? "anime" : type === "tv" ? "series" : "movies";
    app.innerHTML = `
            ${bannerMarkup(data.items, {
              eyebrow: `The complete ${label.toLowerCase()} archive`,
              title: label,
              description: isAnime
                ? `Japanese animated series from ${new Date().getFullYear()} back through anime history.`
                : `From ${new Date().getFullYear()} to the classics, ordered newest first.`,
              type,
              itemLabel: isAnime ? "Anime" : undefined,
              switcher,
            })}
            <section class="catalog-section">
                <div class="section-title catalog-heading">
                    <div><span class="eyebrow">Newest to oldest</span><h2>${label} from ${year}</h2><p>${Number(data.total_results).toLocaleString()} titles</p></div>
                    <label class="year-control">Release year
                        <span><select data-year>${Array.from(
                          { length: new Date().getFullYear() - 1873 },
                          (_, index) => new Date().getFullYear() - index,
                        )
                          .map(
                            (option) =>
                              `<option ${option === year ? "selected" : ""}>${option}</option>`,
                          )
                          .join("")}</select>${icon("chevron-down")}</span>
                    </label>
                </div>
                <div class="media-grid">${data.items.map((item) => mediaCard(isAnime ? { ...item, category: "anime", displayLabel: "Anime" } : item)).join("")}</div>
                <nav class="pagination">
                    <button type="button" data-page="${baseRoute}?year=${newerYear}&page=${newerPage}" ${page === 1 && year === new Date().getFullYear() ? "disabled" : ""}>${icon("arrow-left")} Newer</button>
                    <span>${year} · Page <strong>${data.page}</strong> / ${data.total_pages}</span>
                    <button type="button" data-page="${baseRoute}?year=${olderYear}&page=${olderPage}" ${page === data.total_pages && year === minimumYear ? "disabled" : ""}>Older ${icon("arrow-right")}</button>
                </nav>
            </section>`;
    initBanner(app.querySelector("[data-banner]"));
    app
      .querySelector("[data-year]")
      .addEventListener("change", (event) =>
        navigate(`${baseRoute}?year=${event.target.value}&page=1`),
      );
    app
      .querySelectorAll("[data-page]")
      .forEach((button) =>
        button.addEventListener("click", () => navigate(button.dataset.page)),
      );
  };

  const recentSearches = () => readStorage(recentSearchKey).slice(0, 6);
  const rememberSearch = (query) => {
    if (!query) return;
    writeStorage(
      recentSearchKey,
      [
        query,
        ...recentSearches().filter(
          (item) => item.toLowerCase() !== query.toLowerCase(),
        ),
      ].slice(0, 6),
    );
  };

  const renderSearch = async () => {
    const params = new URLSearchParams(location.search);
    let query = params.get("q") || "";
    let type = ["all", "movie", "tv"].includes(params.get("type"))
      ? params.get("type")
      : "all";
    let requestId = 0;
    let debounce;
    app.innerHTML = `
            <section class="search-page">
                <div class="search-workspace">
                    <form class="search-box" data-search-form>
                        ${icon("magnifying-glass")}
                        <input type="search" value="${escapeHtml(query)}" placeholder="Search by title…" autocomplete="off" data-search-input autofocus>
                        <button class="search-clear" type="button" data-search-clear aria-label="Clear search">${icon("xmark")}</button>
                        <button class="search-submit" type="submit">Search</button>
                    </form>
                    <div class="search-filter">
                        <button class="${type === "all" ? "active" : ""}" type="button" data-search-type="all">All</button>
                        <button class="${type === "movie" ? "active" : ""}" type="button" data-search-type="movie">Movies</button>
                        <button class="${type === "tv" ? "active" : ""}" type="button" data-search-type="tv">Series</button>
                    </div>
                    <div class="recent-searches" data-recent></div>
                </div>
                <section class="search-output">
                    <div class="search-output-heading" data-search-heading></div>
                    <div class="media-grid search-grid" data-search-results></div>
                    <div class="search-state" data-search-state></div>
                    <div class="pagination" data-search-pagination></div>
                </section>
            </section>`;

    const input = app.querySelector("[data-search-input]");
    const results = app.querySelector("[data-search-results]");
    const state = app.querySelector("[data-search-state]");
    const heading = app.querySelector("[data-search-heading]");
    const pagination = app.querySelector("[data-search-pagination]");
    const recent = app.querySelector("[data-recent]");

    const drawRecent = () => {
      const items = recentSearches();
      recent.innerHTML = items.length
        ? `<span>Recent</span>${items.map((item) => `<button type="button" data-recent-query="${escapeHtml(item)}">${icon("clock-rotate-left")} ${escapeHtml(item)}</button>`).join("")}<button class="clear-recent" type="button" data-clear-recent>${icon("trash-can")} Clear</button>`
        : "";
      recent.querySelectorAll("[data-recent-query]").forEach((button) =>
        button.addEventListener("click", () => {
          input.value = button.dataset.recentQuery;
          query = input.value.trim();
          performSearch(1);
        }),
      );
      recent
        .querySelector("[data-clear-recent]")
        ?.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          localStorage.removeItem(recentSearchKey);
          localStorage.removeItem(legacyRecentSearchKey);
          drawRecent();
          showToast("Recent searches cleared");
        });
    };

    const performSearch = async (page = 1) => {
      const thisRequest = ++requestId;
      query = input.value.trim();
      const searchUrl = `search?${new URLSearchParams({ ...(query ? { q: query } : {}), type, page })}`;
      history.replaceState({}, "", routeHref(searchUrl));
      results.innerHTML = "";
      pagination.innerHTML = "";
      state.innerHTML = `<span class="mini-loader"></span>`;
      try {
        let data;
        if (query) {
          data = await api("search", { q: query, type, page });
          rememberSearch(query);
          drawRecent();
        } else {
          const home = await api("home");
          const discovery =
            type === "movie"
              ? home.rows.new_movies
              : type === "tv"
                ? home.rows.popular_series
                : [
                    ...home.rows.trending.slice(0, 10),
                    ...home.rows.popular_series.slice(0, 10),
                  ];
          data = {
            items: discovery,
            total_results: discovery.length,
            page: 1,
            total_pages: 1,
          };
        }
        if (thisRequest !== requestId) return;
        state.innerHTML = "";
        heading.innerHTML = `<span class="eyebrow">${query ? `${Number(data.total_results).toLocaleString()} matches` : "Explore what’s popular"}</span><h2>${query ? `Results for “${escapeHtml(query)}”` : "Start with something people love."}</h2>`;
        results.innerHTML = data.items.map(mediaCard).join("");
        if (!data.items.length)
          state.innerHTML = `<div class="empty-panel">${icon("film")}<h3>No titles found</h3><p>Try a shorter title or switch the content type.</p></div>`;
        if (data.total_pages > 1) {
          pagination.innerHTML = `
                        <button type="button" data-search-page="${data.page - 1}" ${data.page <= 1 ? "disabled" : ""}>${icon("arrow-left")} Previous</button>
                        <span>Page <strong>${data.page}</strong> / ${data.total_pages}</span>
                        <button type="button" data-search-page="${data.page + 1}" ${data.page >= data.total_pages ? "disabled" : ""}>Next ${icon("arrow-right")}</button>`;
          pagination
            .querySelectorAll("[data-search-page]")
            .forEach((button) =>
              button.addEventListener("click", () =>
                performSearch(Number(button.dataset.searchPage)),
              ),
            );
        }
      } catch (error) {
        if (thisRequest === requestId)
          state.innerHTML = `<div class="empty-panel"><h3>Search unavailable</h3><p>${escapeHtml(error.message)}</p></div>`;
      }
    };

    app
      .querySelector("[data-search-form]")
      .addEventListener("submit", (event) => {
        event.preventDefault();
        performSearch(1);
      });
    input.addEventListener("input", () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => performSearch(1), 380);
    });
    app.querySelector("[data-search-clear]").addEventListener("click", () => {
      input.value = "";
      input.focus();
      performSearch(1);
    });
    app.querySelectorAll("[data-search-type]").forEach((button) =>
      button.addEventListener("click", () => {
        type = button.dataset.searchType;
        app
          .querySelectorAll("[data-search-type]")
          .forEach((item) => item.classList.toggle("active", item === button));
        performSearch(1);
      }),
    );
    drawRecent();
    await performSearch(Number(params.get("page")) || 1);
    registerCleanup(() => clearTimeout(debounce));
  };

  const renderAbout = () => {
    app.innerHTML = `
      <article class="about-page">
        <section class="about-hero">
          <div class="about-hero-copy">
            <span class="eyebrow">About Streamr</span>
            <h1>A quieter way to find what comes next.</h1>
            <p>Streamr is an independent movie, series, and anime discovery catalog built around fast exploration, personal watch tracking, and a cinematic interface that works across screens.</p>
            <div class="about-actions">
              <a class="primary-button" href="movies" data-link>${icon("compass")} Explore the catalog</a>
              <button class="secondary-button" type="button" data-scroll-target="credits">${icon("arrow-down")} View credits</button>
            </div>
          </div>
          <div class="about-orbit" aria-hidden="true">
            <span class="about-orbit-ring"></span>
            <img src="assets/brand/streamr-mark.svg" alt="">
          </div>
        </section>

        <section class="about-content">
          <div class="about-section-heading">
            <span class="eyebrow">The project</span>
            <h2>Discovery first. Built with intention.</h2>
          </div>
          <div class="about-grid">
            <section class="about-card">
              <span class="about-card-icon">${icon("layer-group")}</span>
              <p class="about-card-number">01</p>
              <h3>One personal catalog</h3>
              <p>Browse movies, series, and anime, search the wider catalog, and keep a private local history of titles you want to continue or revisit.</p>
            </section>
            <section class="about-card">
              <span class="about-card-icon">${icon("code")}</span>
              <p class="about-card-number">02</p>
              <h3>PHP and vanilla JavaScript</h3>
              <p>The interface and routing are built without a frontend framework, backed by a protected PHP application and a responsive design system.</p>
            </section>
            <section class="about-card">
              <span class="about-card-icon">${icon("shield-halved")}</span>
              <p class="about-card-number">03</p>
              <h3>A lawful playback roadmap</h3>
              <p>Any production streaming integration is intended to use a properly licensed content API or authorized playback provider.</p>
            </section>
          </div>

          <section class="developer-section">
            <div>
              <span class="eyebrow">Developer</span>
              <h2>Built and maintained by Railey.</h2>
              <p>Designed as a fast catalog demo with a responsive interface, local watch tracking, TMDB-powered metadata, and a simple PHP plus vanilla JavaScript stack.</p>
            </div>
            <span class="developer-badge">${icon("code")} Developer</span>
          </section>

          <section class="credits-section" id="credits">
            <div class="credits-copy">
              <span class="eyebrow">Data credits</span>
              <h2>Catalog data by The Movie Database.</h2>
              <p>Movie, series, artwork, and related catalog metadata displayed by Streamr are sourced through the TMDB API.</p>
            </div>
            <div class="tmdb-credit">
              <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer" aria-label="Visit The Movie Database">
                <img src="assets/brand/tmdb-logo.svg" alt="TMDB">
              </a>
              <div>
                <strong>This product uses the TMDB API but is not endorsed or certified by TMDB.</strong>
                <p>TMDB and its approved logo are shown only to identify the source of catalog data. Streamr is an independent project and is not affiliated with, endorsed by, or certified by TMDB.</p>
                <a class="credit-link" href="https://www.themoviedb.org/about/logos-attribution" target="_blank" rel="noopener noreferrer">TMDB logos &amp; attribution ${icon("arrow-up-right-from-square")}</a>
              </div>
            </div>
          </section>
        </section>
      </article>`;
    app
      .querySelector("[data-scroll-target]")
      ?.addEventListener("click", (event) => {
        const target = document.getElementById(
          event.currentTarget.dataset.scrollTarget,
        );
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
  };

  const renderLibrary = async () => {
    pageLoader("Opening your library");
    const home = await api("home");
    let items = readStorage(libraryKey);
    app.innerHTML = `
            ${bannerMarkup(home.rows.trending, {
              className: "library-banner",
              eyebrow: "Your personal space",
              title: "My Library",
              staticTitle: "My Library",
              staticDescription: true,
              hideMeta: true,
              hideAction: true,
              description:
                "Continue where you stopped or revisit the stories you finished.",
            })}
            <section class="library-section">
                <div class="library-dashboard" data-library-stats></div>
                <section class="library-analytics">
                    <div class="library-analytics-head">
                      <div>
                        <span class="eyebrow">Viewing analytics</span>
                        <h2>Your watch patterns</h2>
                      </div>
                      <span>Calculated from your local Streamr history</span>
                    </div>
                    <div class="analytics-grid" data-library-analytics></div>
                </section>
                <div class="library-collection-head">
                    <div>
                        <span class="eyebrow">Your collection</span>
                        <h2 data-library-title>Continue Watching</h2>
                        <p data-library-summary></p>
                    </div>
                    <div class="library-tabs">
                        <button class="active" type="button" data-library-tab="watching">${icon("play")} Continue</button>
                        <button type="button" data-library-tab="finished">${icon("check")} Finished</button>
                    </div>
                </div>
                <div class="library-list" data-library-list></div>
            </section>`;
    initBanner(app.querySelector("[data-banner]"));
    const list = app.querySelector("[data-library-list]");
    const stats = app.querySelector("[data-library-stats]");
    const analytics = app.querySelector("[data-library-analytics]");
    const title = app.querySelector("[data-library-title]");
    const summary = app.querySelector("[data-library-summary]");
    let activeTab = "watching";

    const formatLastWatched = (timestamp) => {
      if (!Number(timestamp)) return "Recently added";
      return new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year:
          new Date(timestamp).getFullYear() === new Date().getFullYear()
            ? undefined
            : "numeric",
      }).format(new Date(timestamp));
    };
    const drawStats = () => {
      const continuing = items.filter((item) => !isLibraryFinished(item));
      const finished = items.filter(isLibraryFinished);
      const trackedSeconds = items.reduce(
        (total, item) => total + Math.max(0, Number(item.timestamp) || 0),
        0,
      );
      const hours = trackedSeconds / 3600;
      stats.innerHTML = `
        <article><span class="library-stat-icon">${icon("circle-play")}</span><div><strong>${continuing.length}</strong><small>In progress</small></div></article>
        <article><span class="library-stat-icon">${icon("circle-check")}</span><div><strong>${finished.length}</strong><small>Finished</small></div></article>
        <article><span class="library-stat-icon">${icon("clock")}</span><div><strong>${hours < 1 ? `${Math.round(trackedSeconds / 60)}m` : `${hours.toFixed(hours >= 10 ? 0 : 1)}h`}</strong><small>Time tracked</small></div></article>`;
    };
    const drawAnalytics = () => {
      const total = items.length;
      const finished = items.filter(isLibraryFinished).length;
      const movies = items.filter((item) => item.type !== "tv").length;
      const anime = items.filter((item) => item.category === "anime").length;
      const series = items.filter(
        (item) => item.type === "tv" && item.category !== "anime",
      ).length;
      const completion = total ? Math.round((finished / total) * 100) : 0;
      const movieShare = total ? Math.round((movies / total) * 100) : 0;
      const seriesShare = total ? Math.round((series / total) * 100) : 0;
      const averageProgress = total
        ? Math.round(
            items.reduce(
              (sum, item) =>
                sum +
                (isLibraryFinished(item)
                  ? 100
                  : Math.max(0, Math.min(100, Number(item.progress) || 0))),
              0,
            ) / total,
          )
        : 0;
      const ranges = [
        { label: "Started", min: 0, max: 24 },
        { label: "Quarter", min: 25, max: 49 },
        { label: "Halfway", min: 50, max: 74 },
        { label: "Almost done", min: 75, max: 100 },
      ].map((range) => ({
        ...range,
        count: items.filter((item) => {
          const progress = isLibraryFinished(item)
            ? 100
            : Math.max(0, Math.min(100, Number(item.progress) || 0));
          return progress >= range.min && progress <= range.max;
        }).length,
      }));
      const maxCount = Math.max(1, ...ranges.map((range) => range.count));

      analytics.innerHTML = `
        <article class="analytics-card donut-card">
          <div class="analytics-card-title">
            <span>${icon("chart-pie")}</span>
            <div><h3>Completion rate</h3><p>${finished} of ${total} titles completed</p></div>
          </div>
          <div class="donut-row">
            <div class="donut-chart" style="--value:${completion}%">
              <div><strong>${completion}%</strong><small>finished</small></div>
            </div>
            <div class="analytics-legend">
              <span><i class="legend-accent"></i>Finished <b>${finished}</b></span>
              <span><i class="legend-muted"></i>In progress <b>${Math.max(0, total - finished)}</b></span>
              <span class="analytics-average">Average progress <strong>${averageProgress}%</strong></span>
            </div>
          </div>
        </article>
        <article class="analytics-card donut-card">
          <div class="analytics-card-title">
            <span>${icon("shapes")}</span>
            <div><h3>Content mix</h3><p>What you keep coming back to</p></div>
          </div>
          <div class="donut-row">
            <div class="donut-chart mix" style="--movies:${movieShare}%;--series:${movieShare + seriesShare}%">
              <div><strong>${total}</strong><small>titles</small></div>
            </div>
            <div class="analytics-legend">
              <span><i class="legend-accent"></i>Movies <b>${movies}</b></span>
              <span><i class="legend-blue"></i>Series <b>${series}</b></span>
              <span><i class="legend-pink"></i>Anime <b>${anime}</b></span>
              <span class="analytics-average">Top format <strong>${Math.max(movies, series, anime) === movies ? "Movies" : Math.max(movies, series, anime) === series ? "Series" : "Anime"}</strong></span>
            </div>
          </div>
        </article>
        <article class="analytics-card distribution-card">
          <div class="analytics-card-title">
            <span>${icon("chart-column")}</span>
            <div><h3>Progress distribution</h3><p>Where your current titles stand</p></div>
          </div>
          <div class="distribution-chart">
            ${ranges
              .map(
                (range) => `
                  <div class="distribution-column">
                    <span>${range.count}</span>
                    <div><i style="height:${Math.max(range.count ? 14 : 3, (range.count / maxCount) * 100)}%"></i></div>
                    <small>${range.label}</small>
                  </div>`,
              )
              .join("")}
          </div>
        </article>`;
    };
    const draw = (tab) => {
      activeTab = tab;
      const filtered = items.filter((item) =>
        tab === "finished" ? isLibraryFinished(item) : !isLibraryFinished(item),
      );
      title.textContent =
        tab === "finished" ? "Finished Stories" : "Continue Watching";
      summary.textContent = filtered.length
        ? `${filtered.length} ${filtered.length === 1 ? "title" : "titles"} in this collection`
        : tab === "finished"
          ? "Completed titles will collect here."
          : "Your next chapter will appear here.";
      list.innerHTML = filtered.length
        ? filtered
            .map((item) => {
              const progress = Math.max(
                0,
                Math.min(100, Number(item.progress) || 0),
              );
              const watchLink = mediaUrl(
                item,
                item.type === "tv"
                  ? { season: item.season || 1, episode: item.episode || 1 }
                  : {},
              );
              const context =
                item.type === "tv"
                  ? `Season ${item.season || 1} · Episode ${item.episode || 1}`
                  : `${escapeHtml(item.year)} · Movie`;
              return `
                    <article class="library-card">
                        <a class="library-art" href="${watchLink}" data-link>
                          ${artwork({ ...item, poster: item.backdrop || item.poster })}
                          <span class="library-status">${isLibraryFinished(item) ? `${icon("check")} Finished` : `${Math.round(progress)}% watched`}</span>
                          <span class="library-hover-play">${icon(isLibraryFinished(item) ? "rotate-right" : "play")}</span>
                        </a>
                        <div class="library-copy">
                            <div class="library-card-top">
                          <span class="eyebrow">${item.category === "anime" ? "Anime" : item.type === "tv" ? "Series" : "Movie"}</span>
                              <button class="library-remove" type="button" data-library-remove="${escapeHtml(`${item.type}:${item.id}`)}" aria-label="Remove ${escapeHtml(item.title)} from library">${icon("xmark")}</button>
                            </div>
                            <h2>${escapeHtml(item.title)}</h2>
                            <span class="library-context">${context}</span>
                            <p>${escapeHtml(item.overview || "")}</p>
                            <div class="library-card-footer">
                              <a class="library-resume" href="${watchLink}" data-link>${icon(isLibraryFinished(item) ? "rotate-right" : "play")} ${isLibraryFinished(item) ? "Watch again" : "Resume"}</a>
                              <small>${icon("clock")} ${formatLastWatched(item.watchedAt)}</small>
                            </div>
                            <div class="progress-bar" aria-label="${Math.round(progress)} percent watched"><i style="width:${isLibraryFinished(item) ? 100 : progress}%"></i></div>
                        </div>
                    </article>`;
            })
            .join("")
        : `<div class="empty-panel library-empty">${icon(tab === "finished" ? "check-double" : "bookmark")}<h3>${tab === "finished" ? "Nothing finished yet" : "Your queue is ready"}</h3><p>${tab === "finished" ? "Finish a story and it will be archived here for another night." : "Start any movie or series and Streamr will remember your place."}</p><a class="primary-button" href="${tab === "finished" ? "movies" : ""}" data-link>${icon("compass")} Browse titles</a></div>`;
      list.querySelectorAll("[data-library-remove]").forEach((button) =>
        button.addEventListener("click", () => {
          const [type, id] = button.dataset.libraryRemove.split(":");
          items = items.filter(
            (item) => !(item.type === type && String(item.id) === id),
          );
          writeStorage(libraryKey, items);
          drawStats();
          drawAnalytics();
          draw(activeTab);
          showToast("Removed from My Library");
        }),
      );
    };
    app.querySelectorAll("[data-library-tab]").forEach((button) =>
      button.addEventListener("click", () => {
        app
          .querySelectorAll("[data-library-tab]")
          .forEach((item) => item.classList.toggle("active", item === button));
        draw(button.dataset.libraryTab);
      }),
    );
    drawStats();
    drawAnalytics();
    draw("watching");
  };

  const searchableSelect = (root, onSelect) => {
    const input = root.querySelector('input[type="text"]');
    const hidden = root.querySelector('input[type="hidden"]');
    const options = [...root.querySelectorAll("[data-option]")];
    const empty = root.querySelector(".select-empty");
    let highlighted = -1;
    const visible = () => options.filter((option) => !option.hidden);
    const open = () => {
      document.querySelectorAll(".search-select.open").forEach((other) => {
        if (other !== root) other.classList.remove("open");
      });
      root.classList.add("open");
      input.setAttribute("aria-expanded", "true");
    };
    const close = () => {
      root.classList.remove("open");
      input.setAttribute("aria-expanded", "false");
      highlighted = -1;
      options.forEach((option) => option.classList.remove("highlighted"));
    };
    const choose = (option) => {
      hidden.value = option.dataset.value;
      input.value = option.dataset.label;
      options.forEach((item) =>
        item.classList.toggle("selected", item === option),
      );
      close();
      onSelect?.(option.dataset.value, option.dataset.label);
    };
    const filter = () => {
      const query = input.value.trim().toLowerCase();
      options.forEach(
        (option) =>
          (option.hidden =
            query !== "" &&
            !option.dataset.label.toLowerCase().includes(query)),
      );
      empty.hidden = visible().length > 0;
      open();
    };
    input.addEventListener("focus", () => {
      input.select();
      options.forEach((option) => (option.hidden = false));
      empty.hidden = options.length > 0;
      open();
    });
    input.addEventListener("input", filter);
    root.querySelector(".select-toggle").addEventListener("click", () => {
      if (root.classList.contains("open")) close();
      else input.focus();
    });
    options.forEach((option) =>
      option.addEventListener("click", () => choose(option)),
    );
    input.addEventListener("keydown", (event) => {
      const available = visible();
      if (event.key === "Escape") close();
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        highlighted =
          event.key === "ArrowDown"
            ? Math.min(available.length - 1, highlighted + 1)
            : Math.max(0, highlighted - 1);
        options.forEach((option) => option.classList.remove("highlighted"));
        available[highlighted]?.classList.add("highlighted");
        available[highlighted]?.scrollIntoView({ block: "nearest" });
      }
      if (event.key === "Enter" && available.length) {
        event.preventDefault();
        choose(available[Math.max(0, highlighted)]);
      }
    });
    return { close, value: () => hidden.value };
  };

  const selectMarkup = ({ label, name, value, selectedLabel, options }) => `
        <div class="search-select" data-select="${name}">
            <label>${escapeHtml(label)}</label>
            <input type="hidden" name="${name}" value="${escapeHtml(value)}">
            <div class="select-control">
                <input type="text" value="${escapeHtml(selectedLabel)}" placeholder="Search ${escapeHtml(label.toLowerCase())}…" autocomplete="off" aria-expanded="false">
                <button class="select-toggle" type="button" tabindex="-1" aria-label="Open ${escapeHtml(label.toLowerCase())} options">${icon("chevron-down")}</button>
            </div>
            <div class="select-menu">
                ${options.map((option) => `<button class="${String(option.value) === String(value) ? "selected" : ""}" type="button" data-option data-value="${escapeHtml(option.value)}" data-label="${escapeHtml(option.label)}">${escapeHtml(option.label)}</button>`).join("")}
                <span class="select-empty" hidden>No ${escapeHtml(label.toLowerCase())} found.</span>
            </div>
        </div>`;

  const renderWatch = async () => {
    const params = new URLSearchParams(location.search);
    const id = Math.max(1, Number(params.get("id")) || 1);
    const type = params.get("type") === "tv" ? "tv" : "movie";
    const category = params.get("category") === "anime" ? "anime" : "";
    let season = Math.max(1, Number(params.get("season")) || 1);
    let episode = Math.max(1, Number(params.get("episode")) || 1);
    pageLoader("Preparing the demo view");
    const details = await api("details", { id, type });
    let seasonData = type === "tv" ? await api("season", { id, season }) : null;
    if (
      seasonData &&
      !seasonData.episodes.some((item) => item.number === episode)
    )
      episode = seasonData.episodes[0]?.number || 1;
    const selectedEpisode = seasonData?.episodes.find(
      (item) => item.number === episode,
    );
    const seasonOptions = Array.from(
      { length: details.number_of_seasons },
      (_, index) => ({ value: index + 1, label: `Season ${index + 1}` }),
    );
    const episodes = seasonData?.episodes || [];
    const lastKnownEpisode =
      episodes.length > 0
        ? Math.max(...episodes.map((item) => item.number))
        : episode;
    const isFinalKnownEpisode =
      type !== "tv" ||
      (season >= details.number_of_seasons && episode >= lastKnownEpisode);
    const trailer = details.trailer;
    const episodeRail = episodes.length
      ? `
        <section class="episode-picker" aria-label="Episode picker">
          <div class="episode-picker-head">
            <label>Episodes</label>
            <span>${escapeHtml(seasonData.name || `Season ${season}`)}</span>
          </div>
          <div class="season-pills">
            ${seasonOptions.map((option) => `<button class="${Number(option.value) === season ? "active" : ""}" type="button" data-season-jump="${option.value}">${escapeHtml(option.label)}</button>`).join("")}
          </div>
          <div class="episode-list">
            ${episodes
              .map(
                (item) => `
                  <button class="episode-row ${item.number === episode ? "active" : ""}" type="button" data-episode-jump="${item.number}">
                    <span>${String(item.number).padStart(2, "0")}</span>
                    <img src="${escapeHtml(item.thumbnail || details.backdrop || details.poster)}" alt="" loading="lazy">
                    <strong>${escapeHtml(item.name || `Episode ${item.number}`)}</strong>
                    <small>${escapeHtml(item.air_date || "Air date TBA")}</small>
                  </button>`,
              )
              .join("")}
          </div>
        </section>`
      : "";
    app.innerHTML = `
            <section class="watch-page" style="--watch-bg:url('${escapeHtml(details.backdrop || details.poster)}')">
                <aside class="watch-sidebar">
                    <div class="watch-fixed">
                        <button class="back-button" type="button" data-back>${icon("arrow-left")} Back to browse</button>
                        <span class="eyebrow">Catalog demo · ${category === "anime" ? "Anime" : type === "tv" ? "Series" : "Movie"}</span>
                    </div>
                    <div class="watch-scroll">
                        <h1>${escapeHtml(details.title)}</h1>
                        <div class="meta"><strong><i class="fa-solid fa-star"></i> ${details.rating}</strong><span>${details.year}</span>${details.runtime ? `<span>${details.runtime} min</span>` : ""}<span>${escapeHtml(details.genres)}</span></div>
                        ${details.tagline ? `<blockquote>“${escapeHtml(details.tagline)}”</blockquote>` : ""}
                        <p>${escapeHtml(details.overview || "No synopsis is currently available.")}</p>
                        ${
                          type === "tv"
                            ? `
                            <div class="watch-episode-current">
                              <span>${escapeHtml(`Season ${season} · Episode ${episode}`)}</span>
                              <strong>${escapeHtml(selectedEpisode?.name || `Episode ${episode}`)}</strong>
                            </div>
                            ${episodeRail}`
                            : ""
                        }
                        ${
                          trailer
                            ? `<a class="trailer-control" href="${escapeHtml(trailer.url)}" target="_blank" rel="noopener noreferrer">${icon("film")} Open trailer</a>`
                            : `<span class="trailer-control unavailable">${icon("film")} No trailer found</span>`
                        }
                        <button class="finish-control" type="button" data-finish>Mark as finished</button>
                    </div>
                </aside>
                <section class="player-stage" data-player-stage>
                    <div class="player-toolbar"><span>Demo artwork · <strong>Not yet implemented</strong></span><div>${trailer ? `<a href="${escapeHtml(trailer.url)}" target="_blank" rel="noopener noreferrer">${icon("film")} Trailer</a>` : ""}<button type="button" data-fullscreen>${icon("expand")} Full screen</button></div></div>
                    <div class="player-frame demo-frame">
                      ${details.backdrop || details.poster ? `<img src="${escapeHtml(details.backdrop || details.poster)}" alt="${escapeHtml(details.title)} artwork">` : `<span class="art-fallback"><b>streamr</b><small>${escapeHtml(details.title)}</small></span>`}
                      <div class="demo-frame-copy">
                        <span>${icon("image")} Demo preview</span>
                        <strong>${escapeHtml(details.title)}</strong>
                        <p>Playback is not yet implemented. This view shows catalog artwork and metadata.</p>
                      </div>
                    </div>
                </section>
            </section>`;

    const stage = app.querySelector("[data-player-stage]");
    const finishButton = app.querySelector("[data-finish]");
    const savedItems = readStorage(libraryKey);
    const stored =
      savedItems.find(
        (item) => item.id === details.id && item.type === details.type,
      ) || {};
    let currentTime = Math.max(0, Number(stored.timestamp) || 0);
    let duration = Math.max(0, Number(stored.duration) || details.duration);

    const media = { ...details, season, episode, category };
    const save = (patch = {}) => {
      const library = readStorage(libraryKey);
      const previous =
        library.find(
          (item) => item.id === media.id && item.type === media.type,
        ) || {};
      const next = { ...previous, ...media, ...patch, watchedAt: Date.now() };
      writeStorage(
        libraryKey,
        [
          next,
          ...library.filter(
            (item) => !(item.id === media.id && item.type === media.type),
          ),
        ].slice(0, 100),
      );
      finishButton.textContent =
        next.status === "finished"
          ? "Finished ✓"
          : type === "tv"
            ? isFinalKnownEpisode
              ? "Mark series as finished"
              : "Mark episode watched"
            : "Mark as finished";
    };
    app
      .querySelector("[data-back]")
      .addEventListener("click", () =>
        history.length > 1 ? history.back() : navigate(""),
      );
    app
      .querySelector("[data-fullscreen]")
      .addEventListener("click", () =>
        document.fullscreenElement
          ? document.exitFullscreen()
          : stage.requestFullscreen(),
      );
    finishButton.addEventListener("click", () => {
      const current = readStorage(libraryKey).find(
        (item) => item.id === media.id && item.type === media.type,
      );
      const finished = isLibraryFinished(current);
      currentTime = finished ? 0 : duration;
      save({
        status: finished
          ? "watching"
          : isFinalKnownEpisode
            ? "finished"
            : "watching",
        seriesFinished:
          type === "tv" ? !finished && isFinalKnownEpisode : undefined,
        progress: finished ? 0 : 100,
        timestamp: currentTime,
        duration,
      });
      if (!finished && type === "tv" && !isFinalKnownEpisode)
        showToast("Episode saved in Continue Watching");
    });
    if (type === "tv") {
      app.querySelectorAll("[data-season-jump]").forEach((button) =>
        button.addEventListener("click", () =>
          navigate(
            `watch?${new URLSearchParams({
              id,
              type,
              ...(category ? { category } : {}),
              season: button.dataset.seasonJump,
              episode: 1,
            })}`,
          ),
        ),
      );
      app.querySelectorAll("[data-episode-jump]").forEach((button) =>
        button.addEventListener("click", () =>
          navigate(
            `watch?${new URLSearchParams({
              id,
              type,
              ...(category ? { category } : {}),
              season,
              episode: button.dataset.episodeJump,
            })}`,
          ),
        ),
      );
    }
    save({
      status: isLibraryFinished(stored) ? "finished" : "watching",
      seriesFinished: type === "tv" ? isLibraryFinished(stored) : undefined,
    });
  };

  const renderRoute = async () => {
    routeController?.abort();
    const controller = new AbortController();
    routeController = controller;
    cleanup();
    window.scrollTo(0, 0);
    const route = currentRoute();
    updateNavigation(route);
    try {
      if (route === "home") await renderHome();
      else if (route === "movies") await renderBrowse("movie");
      else if (route === "series") await renderBrowse("tv");
      else if (route === "anime") await renderBrowse("anime");
      else if (route === "search") await renderSearch();
      else if (route === "library") await renderLibrary();
      else if (route === "about") renderAbout();
      else if (route === "watch") await renderWatch();
      else navigate("", { replace: true });
      if (controller.signal.aborted) return;
      initCardPreviews(app);
      document.title = `${route === "home" ? "Home" : route.charAt(0).toUpperCase() + route.slice(1)} | Streamr`;
    } catch (error) {
      if (error.name === "AbortError" || controller.signal.aborted) return;
      errorView(error);
    }
  };

  document.addEventListener("click", (event) => {
    const routeButton = event.target.closest(
      "button[data-route], a[data-route]",
    );
    if (routeButton) {
      event.preventDefault();
      navigate(routeButton.dataset.route);
      return;
    }
    const link = event.target.closest("a[data-link]");
    if (
      !link ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      link.target === "_blank"
    )
      return;
    const href = link.getAttribute("href") || "";
    if (/^(?:https?:|mailto:|tel:|#)/i.test(href)) return;
    event.preventDefault();
    navigate(href === "./" ? "" : href.replace(/^\.\//, ""));
  });
  window.addEventListener("popstate", renderRoute);
  document.querySelectorAll("[data-current-year]").forEach((element) => {
    element.textContent = new Date().getFullYear();
  });
  window.addEventListener(
    "scroll",
    () => header.classList.toggle("scrolled", window.scrollY > 24),
    { passive: true },
  );
  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && !event.target.matches("input,textarea")) {
      event.preventDefault();
      navigate("search");
    }
  });

  renderRoute();
})();
