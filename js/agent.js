/* Marketplace assistant powered by the existing on-device textile engine. */
const LoomAgent = (() => {
  const prompts = {
    buyer: ["Find blue cotton sarees under ₹3000", "How do I request a sample?", "Check my requests"],
    weaver: ["Draft a collection from my notes", "Summarise my inbox", "How do I share my collection?"]
  };

  function reply(role, input, { account, lang, listings, messages }) {
    const question = input.toLowerCase();
    if (role === "buyer") {
      if (/\b(my requests|status|track)\b/.test(question)) {
        return {
          text: messages.length
            ? `You've sent ${messages.length} request(s). ${messages.filter((m) => m.status === "new").length} still awaiting a response. Open Requests to see each status and any replies.`
            : "You haven't sent any requests yet. Open a collection to see the available options.",
          link: ["Open Requests", "#/buyer/requests"]
        };
      }
      if (/\b(sample|trial|contact|changes?|customise|customize)\b/.test(question) &&
          /^(how|can|where|what|i want to)\b/.test(question)) {
        return {
          text: "Open a collection to request a sample, start a trial order, contact the weaver, or ask for a design change. Check the price, minimum quantity and lead time on the collection page before submitting.",
          link: ["Browse collections", "#/buyer/find"]
        };
      }
      const intent = AI.understand(input);
      if (!AI.intentIsEmpty(intent)) {
        const matches = AI.rank(listings, intent, lang)
          .filter(({ reasons }) => reasons.some(({ ok }) => ok !== "no"))
          .slice(0, 3);
        return {
          text: matches.length
            ? "Here are the closest collections I found. Check the details against your budget, quantity and deadline."
            : "I couldn't find a collection matching those details. Try a different colour, fabric or budget.",
          matches, search: input
        };
      }
      return { text: "Tell me the garment, fabric, colours, budget or quantity you need. You can also ask how to request a sample or check your requests." };
    }

    if (/\b(inbox|messages?|requests?)\b/.test(question)) {
      const pending = messages.filter((m) => m.status === "new").length;
      const unseenTrials = messages.filter((m) => m.type === "trial" && !m.seen).length;
      return {
        text: messages.length
          ? `Your inbox has ${messages.length} item(s). ${pending} awaiting a response and ${unseenTrials} unread trial order(s). Open Messages to review the details and reply.`
          : "Your inbox is empty.",
        link: ["Open Messages", "#/weaver/inbox"]
      };
    }
    if (/\b(share|promote|poster|video|whatsapp)\b/.test(question)) {
      return {
        text: "Open your Collections and select the ad kit for a published collection. You can download your poster or video, use the WhatsApp caption, or share the collection link.",
        link: ["Open Collections", "#/weaver/home"]
      };
    }
    const details = AI.understandMaker(input);
    if (details.garment || details.fabric || details.colours.length || details.styles.length ||
        details.price || details.leadDays || details.minQty || details.capacity) {
      const garment = [
        details.fabric && AI.word("fabric", details.fabric, "en"),
        details.garment && AI.word("garment", details.garment, "en")
      ].filter(Boolean).join(" ");
      const description = [
        garment,
        ...details.colours.map((colour) => AI.word("colour", colour, "en")),
        ...details.styles.map((style) => AI.word("style", style, "en"))
      ].filter(Boolean).join(", ");
      const terms = [
        details.price && `₹${details.price.toLocaleString("en-IN")} per piece`,
        details.minQty && `minimum ${details.minQty} pieces`,
        details.leadDays && `${details.leadDays} days to make`,
        details.capacity && `${details.capacity} pieces per month`
      ].filter(Boolean).join(", ");
      return {
        text: [`Collection notes for ${account.brand}`, description, terms,
          "Review these details and add a photo in the collection editor."].filter(Boolean).join("\n"),
        draft: input
      };
    }
    return { text: "Describe one piece you’ve woven. For example, “indigo cotton saree with an ikat weave, ₹2800 per piece, ready in 12 days.” I’ll pull out details for your collection draft." };
  }

  return { prompts, reply };
})();
