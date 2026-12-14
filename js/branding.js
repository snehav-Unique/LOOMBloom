/* Editorial handloom briefs provide the vibe labels. Palette roles draw on
   https://designsystem.digital.gov/design-tokens/color/system-tokens/ and
   https://github.com/tailwindlabs/tailwindcss/blob/main/packages/tailwindcss/theme.css */
const Branding = (() => {
  const templates = {
    heritage: {
      name: "Loom Heritage", feel: "Rooted, warm and tactile",
      paper: "#fbf7f0", ink: "#40282c", primary: "#68363f", accent: "#c9a14a", surface: "#f1e5d3",
      type: "serif", edge: "woven", radius: 24, motion: .024,
      headline: "From this loom to you",
      photography: "Show the weave up close in soft daylight. Include the border and the maker’s hands.",
      caption: "Start with one detail about how you made the piece. Name the fabric and weave, then invite readers to request a sample.",
      briefs: ["traditional heritage heirloom woven craft regional handloom", "rooted family generations artisan village story vintage", "rustic warm handmade earthy tactile natural dyes"]
    },
    modern: {
      name: "Quiet Studio", feel: "Clean, calm and contemporary",
      paper: "#f4f6f8", ink: "#1b1b1b", primary: "#1a4480", accent: "#73b3e7", surface: "#d9e8f6",
      type: "sans", edge: "solid", radius: 0, motion: .015,
      headline: "Made for everyday wear",
      photography: "Use a plain backdrop, an even crop and one well-lit garment. Leave room around the piece.",
      caption: "Lead with what it feels like to wear. Follow with the fabric and price in a short line.",
      briefs: ["modern contemporary minimal minimalist clean simple", "quiet calm subtle neutral understated monochrome", "urban everyday crisp fresh practical relaxed"]
    },
    festive: {
      name: "Festival Colour", feel: "Bright, expressive and celebratory",
      paper: "#fff2f5", ink: "#40282c", primary: "#822133", accent: "#f45d79", surface: "#f8b9c5",
      type: "sans", edge: "blocks", radius: 38, motion: .037,
      headline: "Colour for the occasion",
      photography: "Start with the brightest colour. Show the whole piece, then crop in on a motif or border.",
      caption: "Name the occasion and the signature colour. Add a short invitation to see the collection.",
      briefs: ["festive festival celebration colourful colorful vibrant bright", "playful bold joyful energetic loud cheerful expressive", "diwali holi party occasion pop lively colourful"]
    },
    premium: {
      name: "Evening Edit", feel: "Refined, dramatic and formal",
      paper: "#1e1517", ink: "#fff2f5", primary: "#822133", accent: "#e8c782", surface: "#40282c",
      type: "serif", edge: "solid", radius: 10, motion: .019,
      headline: "A closer look at the craft",
      photography: "Use directional light and a dark backdrop. Show one close detail of the finish or border.",
      caption: "Put the signature detail first. Describe the material precisely and invite the buyer to ask about a sample.",
      briefs: ["premium luxury luxurious elegant refined exclusive limited", "formal evening dramatic sophisticated editorial elevated", "bridal wedding silk zari gold couture occasion"]
    }
  };
  const words = (value) => value.toLowerCase().match(/\p{L}+/gu) || [];
  const weights = Object.fromEntries(Object.entries(templates).map(([id, template]) => {
    const counts = new Map();
    for (const brief of template.briefs) {
      for (const word of new Set(words(brief))) counts.set(word, (counts.get(word) || 0) + 1);
    }
    return [id, counts];
  }));

  function recommend(brief) {
    const input = [...new Set(words(brief))];
    const candidates = Object.entries(weights).map(([id, counts]) => {
      const cues = input.filter((word) => counts.has(word));
      return { id, cues, score: cues.reduce((total, word) => total + counts.get(word), 0) };
    }).sort((a, b) => b.score - a.score);
    return candidates[0];
  }

  const template = (id) => Object.hasOwn(templates, id) ? templates[id] : null;
  return { templates, template, recommend };
})();
