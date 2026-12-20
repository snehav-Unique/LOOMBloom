const terms = (value) => String(value || "").trim().toLowerCase();
const knownNumber = (value) => typeof value === "number" && Number.isFinite(value);

export function validRequirements(filters) {
  for (const key of ["quantity", "budget", "minBudget"]) {
    const value = filters[key];
    if (value != null && (!Number.isSafeInteger(value) || value < 1 || value > 10000000)) return false;
  }
  if (filters.minBudget && filters.budget && filters.minBudget > filters.budget) return false;
  for (const key of ["fabric", "colour", "region"]) {
    const value = filters[key];
    if (value != null && (typeof value !== "string" || value.length > 100)) return false;
  }
  if (filters.garment && !["saree", "fabric"].includes(filters.garment)) return false;
  const date = filters.deadline;
  return !date || typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
}

export function sourceMatches(data, requirements, now = Date.now()) {
  const { garment, fabric, colour, region, quantity, budget, deadline } = requirements;
  const today = new Date(now);
  const todayUTC = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const days = deadline ? Math.round((Date.parse(deadline) - todayUTC) / 86400000) : null;
  const exact = [];
  const alternatives = [];
  for (const listing of data?.listings || []) {
    if (!listing.published || !["saree", "fabric"].includes(listing.garment)) continue;
    const place = listing.region ?? data.weavers[listing.weaverId]?.place ?? "";
    const differences = [];
    if (garment && listing.garment !== garment) differences.push("Different item");
    if (fabric && terms(listing.fabric) !== terms(fabric)) differences.push("Different fabric");
    if (colour && !listing.colours?.some((item) => terms(item) === terms(colour))) differences.push("Different colour");
    if (region && !terms(place).includes(terms(region))) differences.push(place ? "Different region" : "Region unknown");
    if (requirements.minBudget && knownNumber(listing.price) && listing.price < requirements.minBudget) differences.push("Below price range");
    if (requirements.minBudget && !budget && !knownNumber(listing.price)) differences.push("Price unknown");
    if (budget && (!knownNumber(listing.price) || listing.price > budget)) differences.push(knownNumber(listing.price) ? "Over budget" : "Price unknown");
    if (quantity && (!knownNumber(listing.capacity) || listing.capacity < quantity)) differences.push(knownNumber(listing.capacity) ? "Insufficient batch capacity" : "Batch capacity unknown");
    if (quantity && (!knownNumber(listing.minQty) || listing.minQty > quantity)) differences.push(knownNumber(listing.minQty) ? "Below minimum order" : "Minimum order unknown");
    if (deadline && (!Number.isFinite(days) || !knownNumber(listing.leadDays) || listing.leadDays > days)) differences.push(knownNumber(listing.leadDays) ? "Needed-by date cannot be met" : "Lead time unknown");
    const completed = (data.messages || []).filter((request) => request.weaverId === listing.weaverId && request.status === "completed" && Array.isArray(request.thread) && ["sample", "wholesale", "custom", "standard"].includes(request.type));
    const verified = completed.filter((request) => Number.isInteger(request.review?.rating) && request.review.rating >= 1 && request.review.rating <= 5);
    const signals = Math.min(5, completed.length) + (verified.reduce((sum, item) => sum + item.review.rating, 0) / (verified.length + 2));
    const fit = Number(listing.garment === garment) + Number(terms(fabric) !== "" && terms(fabric) === terms(listing.fabric));
    const capacity = quantity && knownNumber(listing.capacity) ? Math.min(listing.capacity / quantity, 2) : 0;
    const delivery = knownNumber(listing.leadDays) ? 15 / (1 + listing.leadDays) : 0;
    const result = { id: listing.id, differences };
    if (differences.length) alternatives.push(result);
    else exact.push({ result, rank: fit * 10 + capacity + delivery + signals });
  }
  exact.sort((a, b) => b.rank - a.rank || a.result.id.localeCompare(b.result.id));
  alternatives.sort((a, b) => a.differences.length - b.differences.length || a.id.localeCompare(b.id));
  return { exact: exact.map(({ result }) => result), alternatives: alternatives.slice(0, 6) };
}
