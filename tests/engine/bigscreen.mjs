/* Who gets asked about big picture mode, and nothing in web/ that a 2024 TV lacks. */
import { readFileSync, readdirSync } from 'node:fs';

let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `  ${JSON.stringify(detail)}`}`);
}

const source = readFileSync('web/app/bigscreen.js', 'utf8');
const pure = source.slice(source.indexOf('const TV ='), source.indexOf('const onTv'));
const { isTv } = await import(`data:text/javascript,${encodeURIComponent(pure.replace(/const \$ = .*/, ''))}`);

const ASKED = {
  'Samsung TV, Tizen': ['Mozilla/5.0 (SMART-TV; Linux; Tizen 9.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/8.0 Chrome/120.0.6099.5 TV Safari/537.36', 0],
  'LG TV, webOS': ['Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/108.0.5359.211 Safari/537.36', 0],
  'Fire TV, Silk': ['Mozilla/5.0 (Linux; Android 11; AFTKM) AppleWebKit/537.36 (KHTML, like Gecko) Silk/146.1.122 like Chrome/146.0.7680.165 Safari/537.36', 0],
  'Fire TV, Vega OS': ['Mozilla/5.0 (Linux; Kepler 1.1; AFTCA002 user/1234; wv) AppleWebKit/537.36 Mobile Chrome/130.0 Safari/537.36', 0],
  'Sony TV': ['Mozilla/5.0 (Linux; Android 12; BRAVIA VH1 Build/STT2.230505.001.S101; wv) Chrome/126.0 Safari/537.36', 0],
  'Google TV': ['Mozilla/5.0 (Linux; Android 14; Google TV Streamer Build/UTTK.250729.004; wv) Chrome/140.0', 0],
  'Chromecast': ['Mozilla/5.0 (Linux; Android 14; Chromecast HD Build/UTTC.250917.004; wv) Chrome/140.0 Mobile Safari/537.36', 0],
  'Hisense TV': ['Mozilla/5.0 (Linux) Chrome/120.0 Safari/537.36 Model/VIDAA-MTK9603 VIDAA/9.0(Hisense;SmartTV;65E70LEVS)', 0],
  'an Android box without a name': ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', 0],
  'Apple TV': ['Mozilla/5.0 (Apple TV; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15', 0]
};
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36';
const LEFT_ALONE = {
  'Android phone': ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36', 5],
  'iPhone': ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1', 5],
  'Android tablet': ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36', 10],
  'iPad': ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', 5],
  'Fire tablet': ['Mozilla/5.0 (Linux; Android 11; KFTRWI) AppleWebKit/537.36 Silk/140.1 like Chrome/140.0 Safari/537.36', 10],
  'Windows laptop or monitor': [WINDOWS, 0],
  'touch laptop': [WINDOWS, 10],
  'MacBook': ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36', 0],
  'Linux PC': ['Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36', 0],
  'Chromebook': ['Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36', 0]
};
const device = ([userAgent, touches]) => ({ userAgent, touches });

for (const name in ASKED) check(`${name} is asked`, isTv(device(ASKED[name])));
for (const name in LEFT_ALONE) check(`${name} is left alone`, !isTv(device(LEFT_ALONE[name])));

const files = readdirSync('web', { recursive: true }).filter(file => /\.(css|js|html)$/.test(file) && !file.includes('vendor'));
const TOO_NEW = /color-mix\(|light-dark\(|@scope|animation-timeline|Object\.groupBy|\.toSorted\(|\.toReversed\(|\.toSpliced\(|\.with\(|Promise\.withResolvers|URL\.canParse|showPopover|linear\(0/;
const found = files.filter(file => TOO_NEW.test(readFileSync(`web/${file}`, 'utf8')));
check('nothing needs a browser newer than a 2024 TV has', !found.length, found);

process.exit(failed ? 1 : 0);
