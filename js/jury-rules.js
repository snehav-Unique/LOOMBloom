const JuryRules = (() => {
  const flagshipOptions = {
    body: ["red", "indigo"], border: ["gold", "maroon"], pallu: ["red", "maroon"],
    fabric: ["cotton"], length: ["5.5 m", "6 m"]
  };
  const options = (listing) => listing?.options ?? (listing?.id === "l_ilkal" ? flagshipOptions : {});

  function validSpec(listing, spec) {
    const allowed = Object.entries(options(listing));
    return Boolean(allowed.length && spec && Object.keys(spec).length === allowed.length &&
      allowed.every(([zone, values]) => Array.isArray(values) && values.includes(spec[zone])));
  }

  function hasContact(text) {
    return /\b[^\s@]+@[^\s@]+\.[a-z]{2,}\b|(?<![\d,₹])(?:\+?\d[ .()-]?){10,15}(?![\d,])/iu.test(String(text || ""));
  }

  const isUploadedVideo = (video) => typeof video === "string" &&
    /^data:video\/(?:webm|mp4|quicktime|ogg);base64,[A-Za-z0-9+/=]+$/.test(video);

  function hasProductVideo(listing) {
    return listing?.video === "sample-product.webm" || isUploadedVideo(listing?.video);
  }

  function validPins(pins) {
    return Array.isArray(pins) && pins.length <= 8 && pins.every((pin) => pin &&
      [pin.x, pin.y].every((value) => Number.isFinite(value) && value >= 0 && value <= 1) &&
      typeof pin.note === "string" && pin.note.trim() && pin.note.length <= 160 && !hasContact(pin.note));
  }

  return { options, validSpec, hasContact, hasProductVideo, isUploadedVideo, validPins };
})();

if (typeof module !== "undefined") module.exports = JuryRules;
