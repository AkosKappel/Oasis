import type { Folder, Tag } from '@/types/entities';
import type { PageForSuggestions } from '../suggest-organization';

/**
 * A fixed library and sample pages for judging tag and folder suggestions
 * against Chrome's real model (`pnpm eval:ai`). Keep the set stable so runs
 * before and after a prompt change can be compared.
 */
export const SAMPLE_TAGS = [
  'Accessibility',
  'Databases',
  'Design',
  'Finance',
  'Gardening',
  'Health',
  'Hiking',
  'JavaScript',
  'Machine learning',
  'Music',
  'News',
  'Photography',
  'Python',
  'Read later',
  'Recipes',
  'Running',
  'Rust',
  'Travel',
  'Tutorial',
  'Vegetarian',
];

export const SAMPLE_FOLDERS = [
  'Hobbies',
  'Hobbies / Outdoors',
  'Home',
  'Home / Cooking',
  'Home / Garden',
  'Money',
  'Work',
  'Work / Backend',
  'Work / Frontend',
];

export interface SamplePage extends PageForSuggestions {
  /** Tags a careful person would pick; suggestions outside this list count as wrong. */
  tags: string[];
  /** Folder path, or undefined when no folder fits. */
  folder?: string;
}

export const SAMPLE_PAGES: SamplePage[] = [
  {
    title: 'Understanding ownership',
    url: 'https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html',
    description: 'How Rust manages memory without a garbage collector.',
    text: 'Ownership is a set of rules that govern how a Rust program manages memory. Each value has an owner, and the value is dropped when the owner goes out of scope. Borrowing lets code use a value without taking ownership.',
    tags: ['Rust', 'Tutorial'],
    folder: 'Work / Backend',
  },
  {
    title: 'Using promises',
    url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises',
    description: 'A guide to asynchronous JavaScript with promises.',
    text: 'A Promise is an object representing the eventual completion or failure of an asynchronous operation. Chaining then() calls avoids deeply nested callbacks, and async functions make the code read top to bottom.',
    tags: ['JavaScript', 'Tutorial'],
    folder: 'Work / Frontend',
  },
  {
    title: 'Indexes and query planning',
    url: 'https://www.postgresql.org/docs/current/indexes-intro.html',
    description: 'When PostgreSQL uses an index and when it scans the table.',
    text: 'An index lets the database find rows without reading the whole table. The planner compares the estimated cost of an index scan with a sequential scan. Too many indexes slow down inserts and updates.',
    tags: ['Databases'],
    folder: 'Work / Backend',
  },
  {
    title: 'Color contrast for readable text',
    url: 'https://webaim.org/articles/contrast/',
    description: 'WCAG contrast ratios and how to check them.',
    text: 'Text needs a contrast ratio of at least 4.5 to 1 against its background, or 3 to 1 for large text. Low contrast makes pages hard to read for people with low vision and for everyone in bright sunlight.',
    tags: ['Accessibility', 'Design'],
    folder: 'Work / Frontend',
  },
  {
    title: 'Pandas in ten minutes',
    url: 'https://pandas.pydata.org/docs/user_guide/10min.html',
    description: 'A short introduction to DataFrames in Python.',
    text: 'This introduction shows how to create a DataFrame, select columns, filter rows and group data. Pandas reads CSV and Excel files and works well with NumPy arrays.',
    tags: ['Python', 'Tutorial'],
    folder: 'Work / Backend',
  },
  {
    title: 'What is a transformer model?',
    url: 'https://example.org/blog/transformers-explained',
    description: 'Attention, tokens and why large language models work.',
    text: 'Transformer models process text as tokens and use attention to weigh how each token relates to the others. They are trained on large amounts of text and power modern language models.',
    tags: ['Machine learning', 'Read later'],
    folder: 'Work',
  },
  {
    title: 'Creamy mushroom risotto',
    url: 'https://example.com/recipes/mushroom-risotto',
    description: 'A meat-free risotto ready in forty minutes.',
    text: 'Fry the onion and garlic in butter, add the arborio rice and toast it for a minute. Add hot vegetable stock a ladle at a time, then stir in the mushrooms and parmesan at the end.',
    tags: ['Recipes', 'Vegetarian'],
    folder: 'Home / Cooking',
  },
  {
    title: 'Slow-cooked beef stew',
    url: 'https://example.com/recipes/beef-stew',
    description: 'Tender beef, carrots and potatoes in a rich gravy.',
    text: 'Brown the beef in batches, then add onions, carrots and potatoes. Pour in stock and red wine and cook on low heat for three hours until the meat falls apart.',
    tags: ['Recipes'],
    folder: 'Home / Cooking',
  },
  {
    title: 'Growing tomatoes in pots',
    url: 'https://example.net/garden/tomatoes-in-containers',
    description: 'Varieties, watering and feeding for balcony tomatoes.',
    text: 'Choose a large pot with drainage holes and a sunny spot. Water deeply when the top of the soil is dry and feed weekly with a tomato fertilizer once the first flowers appear.',
    tags: ['Gardening'],
    folder: 'Home / Garden',
  },
  {
    title: 'Three days on the Tour du Mont Blanc',
    url: 'https://example.org/trips/tmb-three-days',
    description: 'Route, huts and packing list for a short alpine trek.',
    text: 'We walked from Les Houches to Courmayeur over three days, sleeping in mountain huts. Pack layers, a rain jacket and good boots; the passes can be cold even in July.',
    tags: ['Hiking', 'Travel'],
    folder: 'Hobbies / Outdoors',
  },
  {
    title: 'Couch to 5K: week one',
    url: 'https://example.com/running/couch-to-5k-week-1',
    description: 'A beginner running plan with walk and run intervals.',
    text: 'Run for one minute, then walk for ninety seconds, and repeat eight times. Do this three times in the first week and rest between sessions.',
    tags: ['Running', 'Health'],
    folder: 'Hobbies / Outdoors',
  },
  {
    title: 'How index funds work',
    url: 'https://example.com/money/index-funds',
    description: 'Low-cost investing that follows the whole market.',
    text: 'An index fund buys every company in a market index, so its return follows the market. Low fees matter because they compound over decades of investing.',
    tags: ['Finance'],
    folder: 'Money',
  },
  {
    title: 'Making a household budget',
    url: 'https://example.org/money/household-budget',
    description: 'Track spending and plan savings each month.',
    text: 'List your monthly income and fixed costs, then set limits for groceries, transport and fun. Move savings to a separate account on payday so you do not spend them.',
    tags: ['Finance'],
    folder: 'Money',
  },
  {
    title: 'Long exposure photography at night',
    url: 'https://example.net/photo/night-long-exposure',
    description: 'Tripod, shutter speed and ISO for night scenes.',
    text: 'Use a tripod and a shutter speed of several seconds to capture light trails. Keep the ISO low to reduce noise and focus manually on a bright point.',
    tags: ['Photography', 'Tutorial'],
    folder: 'Hobbies',
  },
  {
    title: 'Learning jazz piano chords',
    url: 'https://example.com/music/jazz-piano-chords',
    description: 'Seventh chords and voicings for beginners.',
    text: 'Start with major seventh, minor seventh and dominant seventh chords. Practice the two-five-one progression in every key with rootless voicings.',
    tags: ['Music', 'Tutorial'],
    folder: 'Hobbies',
  },
  {
    title: 'City council approves new tram line',
    url: 'https://example.org/news/tram-line-approved',
    description: 'Construction starts next spring.',
    text: 'The council voted to build a new tram line connecting the station with the northern districts. Construction is planned to start next spring and take three years.',
    tags: ['News'],
  },
  {
    title: 'Sleep and recovery',
    url: 'https://example.com/health/sleep-and-recovery',
    description: 'Why sleep matters for muscles and memory.',
    text: 'During deep sleep the body repairs muscles and the brain stores memories. Most adults need seven to nine hours, and a regular bedtime helps more than sleeping in.',
    tags: ['Health'],
  },
  {
    title: 'Designing a type scale',
    url: 'https://example.net/design/type-scale',
    description: 'Choosing font sizes that work together.',
    text: 'A type scale multiplies a base size by a fixed ratio to get heading sizes. Fewer sizes make a page feel calmer and easier to scan.',
    tags: ['Design'],
    folder: 'Work / Frontend',
  },
  {
    title: 'A weekend in Lisbon',
    url: 'https://example.com/travel/lisbon-weekend',
    description: 'Trams, viewpoints and pastel de nata.',
    text: 'Ride tram 28 through Alfama, watch the sunset from a miradouro and try pastel de nata in Belém. The city is hilly, so bring comfortable shoes.',
    tags: ['Travel'],
  },
  {
    title: 'Wiring diagram for a doorbell',
    url: 'https://example.org/diy/doorbell-wiring',
    description: 'Replacing an old doorbell transformer.',
    text: 'Turn off the power at the breaker before you start. Connect the transformer to the chime and the button with low-voltage wire, then test the bell.',
    tags: [],
    folder: 'Home',
  },
];

/** The sample library as Oasis records, so the real suggestion code runs unchanged. */
export function sampleLibrary() {
  const tags: Tag[] = SAMPLE_TAGS.map((name, index) => ({
    id: `tag-${index}`,
    name,
    color: '#286443',
    spaceId: 'evaluation',
    createdAt: 0,
    updatedAt: 0,
  }));
  const folders: Folder[] = [];
  for (const path of SAMPLE_FOLDERS) {
    const names = path.split(' / ');
    const parent =
      names.length > 1 ? names.slice(0, -1).join(' / ') : undefined;
    folders.push({
      id: `folder-${path}`,
      name: names.at(-1)!,
      parentId: parent ? `folder-${parent}` : undefined,
      spaceId: 'evaluation',
      sortOrder: folders.length,
      createdAt: 0,
      updatedAt: 0,
    });
  }
  return { tags, folders };
}

export interface SampleResult {
  sample: SamplePage;
  tags: string[];
  folder?: string;
  milliseconds: number;
  error?: string;
}

/** Totals across a run: tag precision and recall, folder accuracy and time. */
export function scoreRun(results: SampleResult[]) {
  let suggested = 0,
    expected = 0,
    correct = 0,
    folders = 0,
    milliseconds = 0;
  for (const result of results) {
    const wanted = new Set(result.sample.tags);
    suggested += result.tags.length;
    expected += wanted.size;
    correct += result.tags.filter((tag) => wanted.has(tag)).length;
    if (result.folder === result.sample.folder) folders++;
    milliseconds += result.milliseconds;
  }
  const ratio = (part: number, whole: number) =>
    whole ? Math.round((part / whole) * 100) : 100;
  return {
    samples: results.length,
    errors: results.filter((result) => result.error).length,
    tagPrecision: ratio(correct, suggested),
    tagRecall: ratio(correct, expected),
    folderAccuracy: ratio(folders, results.length),
    averageMilliseconds: results.length
      ? Math.round(milliseconds / results.length)
      : 0,
  };
}
