function addSarees(data) {
  const ranges = [
    ["sharada","Ilkal Temple","cotton","ilkal","temple",2450],
    ["bagru","Bagru Blossom","cotton","block","floral",2100],
    ["shantipur","Jamdani Vine","cotton","jamdani","floral",3650],
    ["pochampally","Pochampally Diamond","silkcotton","ikat","geometric",4250],
    ["gadwal","Gadwal Peacock","silkcotton","buta","zari",4900],
    ["kanchi","Kanchipuram Brocade","silk","floral","zari",8900],
    ["chanderi","Chanderi Buta","silkcotton","buta","zari",3400],
    ["kalam","Kalamkari Lotus","cotton","kalamkari","floral",2850],
    ["mangalagiri","Mangalagiri Pinstripe","cotton","stripes","zari",1950],
    ["bhagalpur","Bhagalpuri Tussar","tussar","buta","zari",3950]
  ];
  const ids = new Set(data.listings.map(l => l.id));
  const colours = ["red","blue","green","mustard","pink","purple","cream"];
  ranges.forEach(([maker,name,fabric,pattern,border,price], row) => {
    const weaver = data.weavers["w_" + maker];
    if (!weaver) return;
    colours.forEach((colour,col) => {
      const id = "saree_" + (row * 7 + col + 1);
      if (ids.has(id)) return;
      const title = name + " Saree · " + colour[0].toUpperCase() + colour.slice(1);
      data.listings.push({
        id, title, weaverId:weaver.id, brand:weaver.brand, garment:"saree", fabric,
        colours:[colour, row === 2 ? "cream" : "gold"], styles:[pattern,border],
        occasion:row === 1 || row === 8 ? "daily" : "festive", price,
        minQty:10, trialQty:2, leadDays:12, capacity:30, published:true, boosted:false,
        image:{kind:"svg"}, transcript:title + ". Illustrative demo design.", transcriptLang:"en",
        createdAt:Date.UTC(2025,0,1) - row*7 - col,
        stats:{views:{search:0,feed:0,link:0},samples:0,trials:0}
      });
    });
  });
}
if (typeof module !== "undefined") module.exports = addSarees;
