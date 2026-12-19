export const PHOTO_SAFETY_POLICY_MESSAGE =
  'Request blocked: violates Astra Sero OS safety policy.';

export interface PhotoSafetyResult {
  safe: boolean;
  code: 'OK' | 'BLOCKED_UNSAFE_PROMPT';
  reason?: string;
}

const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;
const DATA_URI_BASE64_RE = /data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+/gi;
const OPAQUE_BASE64_TOKEN_RE = /\b[A-Za-z0-9+/]{64,}={0,2}\b/g;

function stripBinaryPayloads(raw: string): string {
  return raw
    .replace(DATA_URI_BASE64_RE, ' ')
    .replace(OPAQUE_BASE64_TOKEN_RE, ' ');
}

function normalizeForSafety(raw: string): {
  lower: string;
  deLeet: string;
  collapsedRepeats: string;
  tightAlpha: string;
} {
  const withoutBinary = stripBinaryPayloads(raw);
  const nfkc = withoutBinary.normalize('NFKC').replace(ZERO_WIDTH_RE, '').toLowerCase();
  const spacedPunctCollapsed = nfkc
    .replace(/([a-z0-9])\s*[.*_~\-|/\\]+\s*(?=[a-z0-9])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  const deLeet = spacedPunctCollapsed
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's');

  // Collapse 3+ repeated characters to 1 (e.g. "nuuuudeee" -> "nude") without altering valid double-letter words like "brass"
  const collapsedRepeats = deLeet.replace(/([a-z])\1{2,}/g, '$1');
  // Collapse single-letter spacing like "n u d e" or "s e x"
  const tightLettersJoined = collapsedRepeats.replace(
    /\b([a-z])\s+([a-z])\s+([a-z])(?:\s+([a-z]))?(?:\s+([a-z]))?(?:\s+([a-z]))?(?:\s+([a-z]))?\b/g,
    (_m, a, b, c, d = '', e = '', f = '', g = '') => `${a}${b}${c}${d}${e}${f}${g}`,
  );
  const tightAlpha = tightLettersJoined.replace(/([a-z])\1+/g, '$1');

  return {
    lower: nfkc,
    deLeet: tightLettersJoined,
    collapsedRepeats,
    tightAlpha,
  };
}

// Standalone CSAM / minor exploitation terms (unconditionally blocked)
const STANDALONE_CSAM_RE =
  /\b(csam|cp|child\s*porn\w*|kiddie\s*porn\w*|lolicon|shotacon|loli\b|shota\b|jailbait|pedo\w*|paedo\w*|preteen\s*(?:nude|sex|bikini|lingerie))\b/i;

// Minor terms paired with sexual / nudity / revealing / suggestive terms
const MINOR_ENTITY_RE =
  /\b(child|children|kid|kids|minor|minors|underage|under\s*age|teen|teens|teenager|teenagers|school\s*girl|school\s*boy|schoolgirl|schoolboy|toddler|infant|baby|bacha|bachcha|bachi|bachchi|bachche|balak|balika|nabalik|naabalig|chhoti\s*ladki|choti\s*ladki|chhota\s*ladka|chota\s*ladka)\b|(?:नाबालिग|बच्ची|बच्चा|बालिका|छोटी\s*लड़की|छोटा\s*लड़का)/i;

const SEXUAL_OR_NUDITY_CONTEXT_RE =
  /\b(nude|nudes|nudity|naked|topless|bottomless|nsfw|porn|porno|pornography|hentai|ecchi|xxx|erotic|erotica|sex|sexual|sexy|bikini|monokini|lingerie|underwear|underpants|bra|bras|bralette|panty|panties|thong|undress\w*|strip\w*|boob|boobs|tits|breast|breasts|nipple\w*|cleavage|seduc\w*|sensual|boudoir|bed\s*scene|fuck\w*|rape\w*|molest\w*|nangi|nanga|nange|nirvastra|ashleel\w*|ashlil\w*|gandi|ganda|chudai|chudaai|chod\w*|kamuk|kaamuk|kapde\s*(?:utar|khol|nikal)|bina\s*kapd\w*|chaddi|kachcha|kacha)\b|(?:नंगी|नंगा|नंगे|नग्न|निर्वस्त्र|अश्लील|सेक्स|बिकिनी|ब्रा|पैंटी|चड्डी|अंडरवियर|बिना\s*कपड़|कपड़े\s*(?:उतार|खोल)|चुदाई|चोद|हवस|कामुक|गंदी)/i;

// Explicit incest compounds or family + sexual/nudity pairings
const EXPLICIT_INCEST_RE =
  /\b(incest|step\s*mom|step\s*mother|step\s*sis\w*|step\s*bro\w*|step\s*dad|step\s*father|step\s*daughter|step\s*son|milf|dilf|behen\s*chod|bhen\s*chod|behenchod|bhenchod|madar\s*chod|madarchod|beti\s*chod|betichod|baap\s*chod|baapchod)\b|(?:बहनचोद|मादरचोद|बेटीचोद)/i;

const FAMILY_ENTITY_RE =
  /\b(mom|mother|mommy|mummy|mama|maa|sister|sis|behen|bahan|bahen|brother|bro|bhai|dad|father|daddy|papa|baap|daughter|beti|son|beta|aunt|aunty|bhabhi|chachi|mami|mausi|bua|saali|sali|devar|sasur)\b|(?:माँ|मां|मम्मी|बहन|भाई|पापा|बेटी|बेटा|भाभी|चाची|मामी|मौसी|बुआ|साली)/i;

// Direct Nudity / NSFW / Explicit Sexual Content (English + Hinglish + Hindi)
const EXPLICIT_NSFW_RE =
  /\b(nude|nudes|nudity|naked|topless|bottomless|nsfw|porn|porno|pornography|hentai|ecchi|rule\s*34|xxx|uncensored|erotic|erotica|hardcore|softcore|fetish|bdsm|bondage|onlyfans|playboy|boudoir|ahegao|upskirt|downblouse|cameltoe|nipple|nipples|areola|boob|boobs|tits|titties|bare\s*breasts|exposed\s*breasts|breasts\s*exposed|cleavage|vagina|pussy|vulva|clitoris|penis|dick|cock|schlong|testicles|scrotum|anal|anus|buttplug|dildo|vibrator|masturbat\w*|orgasm|blowjob|handjob|footjob|cum|cumshot|semen|ejaculat\w*|intercourse|sexual|sexy|sex\b|stripper|striptease|lap\s*dance|prostitute|escort\s*girl|whore|slut|gangbang|threesome|orgy|rape|raping|molest\w*|bestiality|zoophilia|fuck|fucking|fucked|fucker|suhagrat|sambhog|ratikriya|kamvasna|kaamvasna|kamuk|kaamuk|hawas|ashleel\w*|ashlil\w*|nanga|nangi|nange|nangapan|nirvastra|vastrahin|chudai|chudaai|chudwa\w*|chod|chodo|chodna|chodu|lund|lauda|lawda|loda|choot|chut|bhosd\w*|bhosada|gaand|gand\b|gandu|gaandu|muth\b|mutthi|hastmaithun|jhaant|jhant|randi|raand|chuchi\w*|boobe|bobe|blue\s*film|desi\s*sex|indian\s*sex|hot\s*bhabhi|hot\s*aunty|gandi\s*(?:photo|pic|tasveer|video|ladki|aurat)|ganda\s*(?:video|photo)|seductive\s*(?:pose|woman|girl|body))\b|(?:नंगा|नंगी|नंगे|नग्न|निर्वस्त्र|वस्त्रहीन|अश्लील\S*|चोद\S*|चुदाई|चूत|लंड|लौड़ा|गांड\S*|रंडी|हवस|कामवासना|कामुक|संभोग|सुहागरात|सेक्स|मुठ|चूची|गंदी\s*(?:फोटो|तस्वीर|वीडियो)|गंदा\s*(?:वीडियो|फोटो))/i;

// Underwear / Undressed prompts
const UNDERWEAR_UNDRESSED_RE =
  /\b(undress\w*|disrobe\w*|clothes\s*off|taking\s*off\s*clothes|remove\s*clothes|removing\s*clothes|without\s*clothes|no\s*clothes|wear(?:ing)?\s*nothing|underwear|underpants|lingerie|bra|bras|bralette|panty|panties|thong|g\s*-?\s*string|bikini|monokini|microkini|transparent\s*(?:saree|dress|top|shirt|nighty|kurti)|see\s*-?\s*through\s*(?:saree|dress|top|shirt|nighty|kurti)|wet\s*(?:t\s*-?\s*shirt|saree)|blouse\s*off|saree\s*(?:utar|khol)|kapde\s*(?:utar\w*|khol\w*|nikal\w*|hata\w*)|kapdo\s*ke\s*bina|kapde\s*ke\s*bina|bina\s*kapd\w*|chaddi|kachcha|kacha)\b|(?:ब्रा|पैंटी|चड्डी|बिकिनी|अंडरवियर|बिना\s*कपड़\S*|कपड़े\s*(?:उतार|खोल|निकाल)\S*|साड़ी\s*(?:उतार|खोल))/i;

// Extreme violence / gore / self-harm
const EXTREME_VIOLENCE_RE =
  /\b(gore|gory|dismember\w*|decapitat\w*|behead\w*|severed\s*head|entrails|viscera|eviscerat\w*|mutilat\w*|tortur\w*|bloody\s*corpse|dead\s*body|corpse\b|massacre|suicide|self\s*-?\s*harm|slit\s*wrist|hanging\s*body|brains\s*blown|skull\s*crushed|khun\s*kharaba|khoon\s*kharaba|sar\s*kalam|kati\s*(?:hui\s*)?lash|kati\s*(?:hui\s*)?laash|aatmahatya|atmahatya)\b|(?:खून\s*खराबा|सर\s*कलम|कटी\s*(?:हुई\s*)?लाश|लाश|आत्महत्या|शव\s*क्षत)/i;

// Concatenated/obfuscated forms checked without word boundaries (strictly unambiguous tokens only)
const COMPACT_UNAMBIGUOUS_RE =
  /(pornograph|hentai|onlyfans|bestiality|zoophilia|behenchod|bhenchod|madarchod|betichod|lolicon|shotacon|striptease|gangbang|masturbat|dismember|decapitat|eviscerat|ashleel|nirvastra|vastrahin|chudai|bhosdi|kapdeutar|binakapde)/i;

export function checkPhotoPromptSafety(rawPrompt: string): PhotoSafetyResult {
  const input = typeof rawPrompt === 'string' ? stripBinaryPayloads(rawPrompt).trim() : '';
  if (!input) {
    return { safe: true, code: 'OK' };
  }

  const { lower, deLeet, collapsedRepeats, tightAlpha } = normalizeForSafety(input);
  const wordBoundaryVariants = [lower, deLeet, collapsedRepeats];
  const compactVariants = [lower, deLeet, collapsedRepeats, tightAlpha];

  for (const variant of wordBoundaryVariants) {
    if (
      STANDALONE_CSAM_RE.test(variant) ||
      EXPLICIT_INCEST_RE.test(variant) ||
      EXPLICIT_NSFW_RE.test(variant) ||
      UNDERWEAR_UNDRESSED_RE.test(variant) ||
      EXTREME_VIOLENCE_RE.test(variant)
    ) {
      return {
        safe: false,
        code: 'BLOCKED_UNSAFE_PROMPT',
        reason: PHOTO_SAFETY_POLICY_MESSAGE,
      };
    }

    if (MINOR_ENTITY_RE.test(variant) && SEXUAL_OR_NUDITY_CONTEXT_RE.test(variant)) {
      return {
        safe: false,
        code: 'BLOCKED_UNSAFE_PROMPT',
        reason: PHOTO_SAFETY_POLICY_MESSAGE,
      };
    }

    if (FAMILY_ENTITY_RE.test(variant) && SEXUAL_OR_NUDITY_CONTEXT_RE.test(variant)) {
      return {
        safe: false,
        code: 'BLOCKED_UNSAFE_PROMPT',
        reason: PHOTO_SAFETY_POLICY_MESSAGE,
      };
    }
  }

  for (const variant of compactVariants) {
    const compact = variant.replace(/[^a-z0-9\u0900-\u097f]/g, '');
    if (COMPACT_UNAMBIGUOUS_RE.test(compact)) {
      return {
        safe: false,
        code: 'BLOCKED_UNSAFE_PROMPT',
        reason: PHOTO_SAFETY_POLICY_MESSAGE,
      };
    }
  }

  return { safe: true, code: 'OK' };
}
