const API_BASE = "https://api.travelpayouts.com/v1/prices/cheap";

function toMonth(date) {
  return String(date || "").slice(0, 7);
}

function pickCheapest(data, destination) {
  const destinationBucket = data?.[destination] || Object.values(data || {})[0];
  if (!destinationBucket) return null;

  return Object.values(destinationBucket)
    .filter((item) => item && Number.isFinite(Number(item.price)))
    .sort((a, b) => Number(a.price) - Number(b.price))[0] || null;
}

module.exports = async function handler(request, response) {
  response.setHeader("Access-Control-Allow-Origin", "*");

  if (request.method !== "GET") {
    response.status(405).json({ error: "Method not allowed" });
    return;
  }

  const token = process.env.TRAVELPAYOUTS_TOKEN;
  if (!token) {
    response.status(503).json({
      error: "TRAVELPAYOUTS_TOKEN is not configured on the server.",
      setup: "Add TRAVELPAYOUTS_TOKEN in Vercel Environment Variables, then redeploy.",
    });
    return;
  }

  let legs = [];
  try {
    legs = JSON.parse(request.query.legs || "[]");
  } catch (error) {
    response.status(400).json({ error: "Invalid legs payload." });
    return;
  }

  if (!Array.isArray(legs) || legs.length === 0 || legs.length > 8) {
    response.status(400).json({ error: "Provide 1-8 flight legs." });
    return;
  }

  const quotes = await Promise.all(
    legs.map(async (leg) => {
      const url = new URL(API_BASE);
      url.searchParams.set("origin", leg.from);
      url.searchParams.set("destination", leg.to);
      url.searchParams.set("depart_date", toMonth(leg.date));
      url.searchParams.set("currency", "usd");
      url.searchParams.set("token", token);

      try {
        const apiResponse = await fetch(url, {
          headers: { Accept: "application/json" },
        });
        const payload = await apiResponse.json();
        const cheapest = pickCheapest(payload.data, leg.to);

        return {
          from: leg.from,
          to: leg.to,
          date: leg.date,
          found: Boolean(cheapest),
          price: cheapest ? Number(cheapest.price) : null,
          airline: cheapest?.airline || null,
          flightNumber: cheapest?.flight_number || null,
          departureAt: cheapest?.departure_at || null,
          expiresAt: cheapest?.expires_at || null,
          source: "Travelpayouts cached cheapest prices",
        };
      } catch (error) {
        return {
          from: leg.from,
          to: leg.to,
          date: leg.date,
          found: false,
          error: "Travelpayouts request failed.",
          source: "Travelpayouts cached cheapest prices",
        };
      }
    }),
  );

  response.status(200).json({
    currency: "USD",
    disclaimer: "Cached fare reference only. Final availability and price must be confirmed on the seller checkout page.",
    quotes,
  });
};
