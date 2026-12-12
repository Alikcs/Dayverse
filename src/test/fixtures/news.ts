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
