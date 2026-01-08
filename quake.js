const container = d3.select(".canva");

const width = window.innerWidth;
const height = window.innerHeight;

/* Layout safety */
const HUD_WIDTH = 240;
const SAFE_MARGIN = 90;

/* SVG */
const svg = container.append("svg").attr("viewBox", [0, 0, width, height]);

/* Tooltip */
const tooltip = d3.select("body").append("div").attr("class", "tooltip");

/* HUD */
d3.select("body").append("div").attr("class", "hud").html(`
    <div class="title">LIVE SEISMIC ACTIVITY</div>
    <div class="grid">
      <div class="kpi"><div class="label">Events</div><div class="value" id="ev">0</div></div>
      <div class="kpi"><div class="label">Max Mag</div><div class="value" id="mx">0</div></div>
      <div class="kpi"><div class="label">Red Alerts</div><div class="value" id="ra">0</div></div>
      <div class="kpi"><div class="label">Avg Mag</div><div class="value" id="av">0</div></div>
    </div>
  `);

/* Data */
const api =
  "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson";
//const api ="https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_month.geojson";
//const api ="https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/1.0_month.geojson";

/* Scales */
const radiusScale = d3.scaleSqrt().domain([0, 10]).range([3, 15]);
const color = d3
  .scaleOrdinal()
  .domain(["green", "yellow", "orange", "red", null])
  .range(["#2ecc71", "#f1c40f", "#ff9f2a", "#ff3b3b", "#b0bec5"]);

/* Red hover glow */
const defs = svg.append("defs");
defs
  .append("filter")
  .attr("id", "hover-glow")
  .attr("x", "-50%")
  .attr("y", "-50%")
  .attr("width", "200%")
  .attr("height", "200%")
  .append("feDropShadow")
  .attr("dx", 0)
  .attr("dy", 0)
  .attr("stdDeviation", 8)
  .attr("flood-color", "#ff4d4d")
  .attr("flood-opacity", 0.9);

/* ---- KPI COUNT ANIMATION FUNCTION ---- */
function animateValue(selector, end, duration = 1600, decimals = 0) {
  const el = d3.select(selector);
  const start = 0;
  const startTime = performance.now();

  function tick(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const value = start + (end - start) * d3.easeCubicOut(progress);
    el.text(decimals ? value.toFixed(decimals) : Math.round(value));
    if (progress < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

d3.json(api).then((data) => {
  const nodes = data.features.map((d) => ({
    mag: d.properties.mag || 0,
    alert: d.properties.alert,
    place: d.properties.place || "Unknown",
    time: new Date(d.properties.time),
    x:
      Math.random() * (width - HUD_WIDTH - SAFE_MARGIN * 2) +
      HUD_WIDTH +
      SAFE_MARGIN,
    y: Math.random() * (height - SAFE_MARGIN * 2) + SAFE_MARGIN,
  }));

  /* KPI VALUES */
  const ev = nodes.length;
  const mx = d3.max(nodes, (d) => d.mag) || 0;
  const av = d3.mean(nodes, (d) => d.mag) || 0;
  const ra = nodes.filter((d) => d.alert === "red").length;

  /* Animate KPIs */
  animateValue("#ev", ev, 1800);
  animateValue("#mx", mx, 2000, 1);
  animateValue("#av", av, 2200, 1);
  animateValue("#ra", ra, 1800);

  /* Layers */
  const haloLayer = svg.append("g");
  const coreLayer = svg.append("g");

  /* Halos */
  const halos = haloLayer
    .selectAll("circle")
    .data(nodes)
    .join("circle")
    .attr("r", 0)
    .attr("fill", (d) => color(d.alert))
    .style("opacity", 0.12);

  /* Core circles */
  const cores = coreLayer
    .selectAll("circle")
    .data(nodes)
    .join("circle")
    .attr("r", 0)
    .attr("fill", (d) => color(d.alert))
    .attr("stroke", "rgba(255,255,255,.65)")
    .attr("stroke-width", 0.9)
    .style("opacity", 0.96)
    .style("cursor", "pointer");

  /* Entry animation */
  cores
    .transition()
    .delay((_, i) => i * 35)
    .duration(6400)
    .ease(d3.easeCubicOut)
    .attr("r", (d) => radiusScale(d.mag));

  halos
    .transition()
    .delay((_, i) => i * 35 + 300)
    .duration(3000)
    .ease(d3.easeCubicOut)
    .attr("r", (d) => radiusScale(d.mag) * 2.1);

  /* Force simulation */
  const sim = d3
    .forceSimulation(nodes)
    .alpha(0.5)
    .alphaDecay(0.045)
    .velocityDecay(0.38)
    .force("center", d3.forceCenter(width / 2 + HUD_WIDTH / 3, height / 2))
    .force("charge", d3.forceManyBody().strength(1.6))
    .force(
      "collision",
      d3.forceCollide((d) => radiusScale(d.mag) + 3)
    )
    .on("tick", () => {
      cores.attr("cx", (d) => d.x).attr("cy", (d) => d.y);
      halos.attr("cx", (d) => d.x).attr("cy", (d) => d.y);
    });

  /* MORE OBVIOUS IDLE DRIFT */
  d3.interval(() => {
    nodes.forEach((d) => {
      d.vx += (Math.random() - 0.5) * 0.18;
      d.vy += (Math.random() - 0.5) * 0.18;
    });
    sim.alpha(0.18).restart();
  }, 1800);

  /* Breathing */
  d3.timer((t) => {
    cores.attr(
      "r",
      (d) =>
        radiusScale(d.mag) * (1 + Math.sin(t / (1600 + d.mag * 220)) * 0.025)
    );
    halos.attr(
      "r",
      (d) =>
        radiusScale(d.mag) *
        2.1 *
        (1 + Math.sin(t / (1900 + d.mag * 220)) * 0.03)
    );
  });

  /* Hover */
  cores
    .on("mouseover", function (event, d) {
      sim.alphaTarget(0);

      d3.select(this)
        .raise()
        .attr("filter", "url(#hover-glow)")
        .transition()
        .duration(220)
        .attr("stroke", "#ff6666")
        .attr("stroke-width", 2);

      halos
        .filter((h) => h === d)
        .transition()
        .duration(220)
        .style("opacity", 0.35);

      tooltip.style("opacity", 1).html(`
          <strong>Magnitude:</strong> ${d.mag}<br/>
          <strong>Alert:</strong> ${d.alert || "N/A"}<br/>
          <strong>Time:</strong> ${d.time.toLocaleString()}<br/>
          <strong>Location:</strong> ${d.place}
        `);
    })
    .on("mousemove", (event) => {
      tooltip
        .style("left", event.pageX + 16 + "px")
        .style("top", event.pageY - 18 + "px");
    })
    .on("mouseout", function () {
      sim.alphaTarget(0.06);

      d3.select(this)
        .transition()
        .duration(240)
        .attr("stroke", "rgba(255,255,255,.65)")
        .attr("stroke-width", 0.9)
        .on("end", () => d3.select(this).attr("filter", null));

      halos.transition().duration(240).style("opacity", 0.12);
      tooltip.style("opacity", 0);
    });
});

window.addEventListener("resize", () => location.reload());

/*
const canvas = d3.select(".canva");
var width = "100%";
var height = "100%";

//const api_url ="https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson";
const api_url =
  "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_month.geojson";

const svg = canvas.append("svg").attr("width", width).attr("height", height);

//Define the div for the tooltip
var div = d3
  .select("body")
  .append("div")
  .attr("class", "tooltip")
  .style("opacity", 0);

//Parse Json
d3.json(api_url).then((data) => {
  //Here we have our data and start putting all together
  const circle = svg
    .selectAll("circle")
    .data(data.features)
    .enter()
    .append("circle");

  circle
    .attr(
      "cx",
      (d, i) => Math.floor(Math.random() * 200) + d.properties.mag * i
    )
    .attr("cy", (d) => Math.floor(Math.random() * 100) + d.properties.mag)
    .attr("r", (d) => d.properties.mag * 2)
    .attr("fill", (d) => d.properties.alert || "#2c2c2c")
    .style("cursor", "pointer")

    // HOVER IN
    .on("mouseover", function (event, d) {
      d3.select(this)
        .raise() // bring to front (important!)
        .transition()
        .duration(220)
        .ease(d3.easeCubicOut)
        .attr("r", d.properties.mag * 2.6)
        .style("opacity", 0.7);

      div.transition().duration(200).style("opacity", 0.9);
      div
        .html("<p> Mag: " + d.properties.mag + "</p>")
        .style("left", d3.event.pageX + "px")
        .style("top", d3.event.pageY + "px");
    })

    // HOVER OUT
    .on("mouseout", function (event, d) {
      d3.select(this)
        .transition()
        .duration(220)
        .ease(d3.easeCubicIn)
        .attr("r", d.properties.mag * 2)
        .style("opacity", 1);

      div.transition().duration(500).style("opacity", 0);
    });
});
*/
