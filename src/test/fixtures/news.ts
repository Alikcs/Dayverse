// Fictional test data only. Production code must never import these fixtures.
export const NEWS_FIXTURE_PAYLOAD = {
  count: 3,
  next: null,
  previous: null,
  results: [
    {
      id: 101,
      title: '[TEST FIXTURE] Orbital telescope research',
      summary: 'Fictional test fixture: a scientific telescope experiment studies an exoplanet.',
      news_site: 'Test Observatory',
      url: 'https://example.test/research?edition=1&utm_source=fixture#details',
      published_at: '2026-12-12T08:00:00Z',
    },
    {
      id: 102,
      title: '[TEST FIXTURE] Reusable rocket software contract',
      summary:
        'Fictional test fixture: a company signs a commercial contract for reusable rocket software.',
      news_site: 'Test Industry',
      url: 'https://example.test/technology',
      published_at: '2026-12-11T08:00:00Z',
    },
    {
      id: 103,
      title: '[TEST FIXTURE] Quiet orbital mission diary',
      summary: 'Fictional test fixture: a crew shares a calm diary from orbit.',
      news_site: 'Test Orbital Diary',
      url: 'https://example.test/diary',
      published_at: null,
    },
  ],
};

export const NEWS_FIXTURE_TITLES = NEWS_FIXTURE_PAYLOAD.results.map((article) => article.title);

// Separate ranking scenarios: eight fictional records, including older articles and neutral scope.
export const RECOMMENDATION_FIXTURE_PAYLOAD = {
  count: 8,
  next: null,
  previous: null,
  results: [
    {
      id: 901,
      title: '[TEST FIXTURE] Quiet orbit newest',
      summary: 'Fictional test fixture: a calm crew diary from orbit.',
      news_site: 'Test Orbit',
      url: 'https://example.test/ranking/quiet-newest',
      published_at: '2026-12-12T09:00:00Z',
    },
    {
      id: 902,
      title: '[TEST FIXTURE] Software note',
      summary: 'Fictional test fixture: software and hardware updates from orbit.',
      news_site: 'Test Technology',
      url: 'https://example.test/ranking/software',
      published_at: '2026-12-12T08:00:00Z',
    },
    {
      id: 903,
      title: '[TEST FIXTURE] Research note',
      summary: 'Fictional test fixture: a scientific research experiment in orbit.',
      news_site: 'Test Science',
      url: 'https://example.test/ranking/research',
      published_at: '2026-12-12T07:00:00Z',
    },
    {
      id: 904,
      title: '[TEST FIXTURE] Market note',
      summary: 'Fictional test fixture: a commercial company announces investment funding.',
      news_site: 'Test Business',
      url: 'https://example.test/ranking/market',
      published_at: '2026-12-12T06:00:00Z',
    },
    {
      id: 905,
      title: '[TEST FIXTURE] Observatory study archive',
      summary: 'Fictional test fixture: an older astronomy study from an observatory.',
      news_site: 'Test Science',
      url: 'https://example.test/ranking/observatory',
      published_at: '2026-12-10T09:00:00Z',
    },
    {
      id: 906,
      title: '[TEST FIXTURE] Hardware archive',
      summary: 'Fictional test fixture: an older hardware and software update.',
      news_site: 'Test Technology',
      url: 'https://example.test/ranking/hardware',
      published_at: '2026-12-09T09:00:00Z',
    },
    {
      id: 907,
      title: '[TEST FIXTURE] Commercial investment archive',
      summary: 'Fictional test fixture: an older commercial investment report from a company.',
      news_site: 'Test Business',
      url: 'https://example.test/ranking/investment',
      published_at: '2026-12-08T09:00:00Z',
    },
    {
      id: 908,
      title: '[TEST FIXTURE] Quiet crew archive',
      summary: 'Fictional test fixture: an older calm crew diary from orbit.',
      news_site: 'Test Orbit',
      url: 'https://example.test/ranking/quiet-archive',
      published_at: '2026-12-07T09:00:00Z',
    },
  ],
};
