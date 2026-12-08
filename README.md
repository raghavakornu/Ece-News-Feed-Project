
# ECE//DAILY — ECE News Feed

ECE//DAILY is a news aggregator built to make keeping up with developments in Electronics and Computer Engineering a little easier.

Instead of visiting multiple engineering publications separately, the project brings their latest articles together in one place. The feed automatically fetches, processes, and categorises articles so that readers can follow the areas they are interested in.

The interface follows a dark, cyberpunk-inspired design with an oscilloscope animation, glitch effects, and interactive news cards.

## Features

- **Multiple News Sources:** Fetches articles from IEEE Spectrum, EE Times, and Semiconductor Engineering.
- **Automatic Categorisation:** Organises articles into different ECE domains using keyword-based classification.
- **Category Filtering:** Browse all articles or filter them by a particular field.
- **Refresh Functionality:** Retrieve the latest articles without manually reloading the page.
- **Local Caching:** Stores previously fetched articles in the browser so that cached stories can be displayed when the feeds are temporarily unavailable.
- **Responsive Interface:** Designed to work across different screen sizes.
- **Live Clock:** Displays the current local time.
- **Interactive Animations:** Includes animated transitions, glitch effects, an oscilloscope waveform, and interactive article cards.

## Categories

Articles are automatically classified into the following categories:

| Category | Topics |
|---|---|
| Semiconductors | Semiconductor technology and related developments |
| VLSI | FPGA, ASIC, RISC-V, CPU, GPU, and chip architecture |
| Power | Power electronics, batteries, converters, and energy |
| RF / Wireless | 5G, 6G, antennas, radar, and wireless communication |
| Embedded | Microcontrollers, IoT, firmware, and sensors |
| Signal Processing | DSP, Fourier transforms, FFT, filtering, and signal algorithms |

The classification is based on keywords found in the article title and description. Articles that do not match the other categories are placed under Semiconductors by default.

## News Sources

The application currently retrieves articles from:

1. [IEEE Spectrum](https://spectrum.ieee.org/)
2. [EE Times](https://www.eetimes.com/)
3. [Semiconductor Engineering](https://semiengineering.com/)

Up to 10 recent articles are retrieved from each source during a feed refresh.

## Tech Stack

| Technology | Purpose |
|---|---|
| HTML5 | Page structure |
| CSS3 | Styling, layout, and responsive design |
| JavaScript | Feed processing and application logic |
| Anime.js | Animations and visual effects |
| SVG | Custom logo and oscilloscope graphics |
| Netlify Functions | Server-side RSS feed relay |
| RSS / Atom | News feed formats |
| LocalStorage | Caching previously fetched articles |

## Project Structure

```text
ECE-News-Feed-Project/
│
├── index.html
├── styles.css
├── script.js
├── logo.svg
│
└── netlify/
    └── functions/
        └── feed.mts
```

### File Description

- `index.html` – Contains the main page structure, navigation, category filters, news feed, and external library references.
- `styles.css` – Handles the visual design, responsive layout, typography, transitions, and animations.
- `script.js` – Handles RSS fetching, article processing, categorisation, filtering, caching, and dynamic UI updates.
- `logo.svg` – Custom SVG logo used in the application.
- `netlify/functions/feed.mts` – Serverless function that retrieves RSS feeds from an approved list of publications.

## How It Works

### 1. Fetching RSS Feeds

The application retrieves RSS feeds from the three configured publications.

Since browsers generally cannot directly access external RSS feeds because of Cross-Origin Resource Sharing (CORS) restrictions, the application uses a relay mechanism.

The relays are attempted in the following order:

1. Netlify serverless function.
2. AllOrigins proxy.
3. CodeTabs proxy.
4. RSS2JSON API.

If one relay fails or times out, the application tries the next available relay.

The Netlify function only permits requests to the three configured feed URLs, rather than acting as an unrestricted proxy.

### 2. Processing Articles

The retrieved RSS and Atom feeds are parsed into JavaScript objects.

The application extracts the following information:

- Article title
- Source publication
- Article URL
- Publication date
- Article description

The descriptions are cleaned of HTML tags, unnecessary whitespace is removed, and longer summaries are shortened before being displayed.

### 3. Automatic Categorisation

The application uses keyword-based classification to assign each article to an ECE category.

It checks the article title and description against predefined keyword patterns.

Word boundaries are used in the matching process to reduce accidental matches with unrelated words.

### 4. Displaying the News Feed

Articles from the available sources are combined and sorted by publication date.

Each article is displayed as an individual card containing its category, publication source, title, summary, and date.

Selecting a category filters the displayed articles without fetching the feeds again.

Clicking an article opens the original publication in a new browser tab.

### 5. Caching and Error Handling

The application stores successfully retrieved articles in browser LocalStorage.

If a subsequent feed request fails, it attempts to display the previously cached articles instead of leaving the feed empty.

It also includes:

- Request timeouts to prevent prolonged loading.
- Fallback relays when a feed service is unavailable.
- Loading skeletons while articles are being retrieved.
- Error messages when neither live feeds nor cached articles are available.
- Protection against older feed requests overwriting newer results.

## Interface and Animations

The interface uses a dark cyberpunk-inspired theme with IBM Plex Mono and IBM Plex Sans typography.

Some of the visual elements include:

- An animated SVG logo.
- An oscilloscope waveform that transitions between sine-like and square-like signals.
- Glitch and terminal-style text animations.
- Animated article cards with staggered reveal effects.
- Cursor-based card tilt and spotlight effects.
- A scroll progress indicator.
- A live digital clock.

Anime.js is used for several of the interface animations. The application also checks the user's reduced-motion preference for its continuous animations and interactive effects.

## Running Locally

The project does not require a frontend build process or package installation.

1. Clone the repository:

```bash
git clone https://github.com/raghavakornu/Ece-News-Feed-Project.git
```

2. Navigate to the project directory:

```bash
cd Ece-News-Feed-Project
```

3. Start the project using VS Code Live Server or another local static server.

4. Open the application in your browser.

**Note:** The Netlify serverless function is available when deployed through Netlify. When running locally without the Netlify CLI, the application can attempt to use its external fallback relays.

An active internet connection is required for retrieving articles and loading external libraries and fonts.

## Deployment

The project can be deployed as a static website on Netlify.

The `netlify/functions/feed.mts` function is used to provide the `/api/feed` endpoint.

The function:

- Accepts requests for approved RSS feed URLs.
- Fetches the corresponding RSS content.
- Returns the feed as XML.
- Applies caching headers to reduce repeated requests.
- Handles upstream failures and timeouts.

The function also restricts requests to the configured publications.

## Future Improvements

Some additions that could make the project more useful:

- Search articles by title or keyword.
- Bookmark articles for later reading.
- Add more engineering publications and RSS sources.
- Allow users to customise their preferred categories.
- Improve article classification beyond keyword matching.
- Add persistent user preferences.
- Introduce a dedicated mobile-friendly reading experience.

---

**Built for daily ECE reading.**
