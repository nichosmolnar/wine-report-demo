// ---------------------------------------------------------------------------
// Config: titles, axis labels and colors for each chart. Tweak freely.
// ---------------------------------------------------------------------------
const PALETTE = {
  redDark: "#9e1b1b",
  redLight: "#e3a0a0",
  orangeDark: "#c8601a",
  blueNavy: "#0b2a4a",
  blueDark: "#1f4e79",
  blueDeep: "#2f6aa3",
  blueMid: "#4f81b5",
  blueLight: "#a9c4e0",
  blueFaint: "#d6e4f0",
  black: "#222",
  grey: "#8c8c8c",
  greyLight: "#d9d9d9",
  greyFaint: "#ececec",
  green: "#2e7d32",
  yellowPale: "#f2e3a0",
};
const P = PALETTE;

// Fills dark enough to need white in-bar text.
const DARK_FILLS = new Set([P.redDark, P.blueNavy, P.blueDark, P.blueDeep, P.blueMid, P.grey, P.black]);

const CONFIG = {
  salesOverview: {
    xLabel: "Year",
    yLabel: "Total Cases Sold",
    y2Label: "Total Net Revenue ($)",
    colors: { cases: P.blueDark, revenue: P.redDark, avg: P.greyLight },
  },
  casesSplit: {
    xLabel: "Year",
    yLabel: "Cases Sold",
    y2Label: "Net Revenue ($)",
    colors: { wholesale: P.blueDark, dtc: P.blueLight, wholesaleRev: P.redDark, dtcRev: P.orangeDark },
  },
  crush: {
    xLabel: "Year",
    yLabel: "Tons",
    colors: { inHouse: P.redDark, custom: P.redLight, capacity: P.greyFaint, callout: "#555", leader: "#bbb", utilization: P.grey, utilHigh: P.green },
  },
  othersStream: {
    xLabel: "Year",
    yLabel: "Share of Cases Sold",
    // Assigned in SKU rank order (SKU A first); the last color is the "Other" catch-all.
    colors: [P.blueDark, P.blueMid, P.blueLight, P.blueFaint, P.redDark, P.yellowPale, P.redLight, P.greyLight],
  },
};

const MARGIN = { top: 20, right: 90, bottom: 60, left: 90 };

const fmtInt = d3.format(",.0f");
const fmtMoney = d3.format("$,.0f");
const fmtMoneyShort = d3.format("$~s");
const fmtPct = d3.format(".1%");

const PROJ_YEAR = "2026";
const fmtYear = (y) => (String(y) === PROJ_YEAR ? `${y} (PROJ)` : y);

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------
function setup(svg, margin = MARGIN) {
  svg.selectAll("*").remove();
  const { width: W, height: H } = svg.node().getBoundingClientRect();
  // viewBox lets the chart scale to the page width when printed.
  svg.attr("viewBox", `0 0 ${W} ${H}`);
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  return {
    g,
    margin,
    width: W - margin.left - margin.right,
    height: H - margin.top - margin.bottom,
  };
}

function drawGrid(g, y, width, yTicks) {
  g.append("g")
    .attr("class", "grid")
    .call(d3.axisLeft(y).ticks(yTicks).tickSize(-width).tickFormat(""));
}

function drawAxes(g, { x, y, y2, width, height, yFormat, y2Format, yTicks }) {
  const xAxis = g.append("g")
    .attr("class", "axis axis-x")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).tickSizeOuter(0).tickFormat(fmtYear));
  const rotated = x.step && x.step() < 38 && x.domain().every((d) => String(d).length <= 6);
  if (rotated) {
    xAxis.selectAll(".tick text")
      .attr("text-anchor", "end")
      .attr("dx", "-0.5em")
      .attr("dy", "0.15em")
      .attr("transform", "rotate(-45)");
  }
  // "2026 (PROJ)" on one line crowds its neighbours (or the x-axis title when rotated).
  xAxis.selectAll(".tick text")
    .filter((d) => String(d) === PROJ_YEAR)
    .text(null)
    .call((t) => {
      t.append("tspan").attr("x", 0).text(PROJ_YEAR);
      t.append("tspan").attr("x", 0).attr("dx", rotated ? "-0.5em" : null).attr("dy", "1.1em").text("(PROJ)");
    });

  g.append("g")
    .attr("class", "axis axis-y")
    .call(d3.axisLeft(y).ticks(yTicks).tickFormat(yFormat || null));

  if (y2) {
    g.append("g")
      .attr("class", "axis axis-y2")
      .attr("transform", `translate(${width},0)`)
      .call(d3.axisRight(y2).tickFormat(y2Format || null));
  }
}

function drawAxisLabels(g, { width, height, margin }, { xLabel, yLabel, y2Label }) {
  if (xLabel) {
    g.append("text")
      .attr("class", "axis-label")
      .attr("x", width / 2)
      .attr("y", height + margin.bottom - 12)
      .attr("text-anchor", "middle")
      .text(xLabel);
  }
  if (yLabel) {
    g.append("text")
      .attr("class", "axis-label")
      .attr("transform", "rotate(-90)")
      .attr("x", -height / 2)
      .attr("y", -margin.left + 20)
      .attr("text-anchor", "middle")
      .text(yLabel);
  }
  if (y2Label) {
    g.append("text")
      .attr("class", "axis-label")
      .attr("transform", "rotate(90)")
      .attr("x", height / 2)
      .attr("y", -(width + margin.right - 20))
      .attr("text-anchor", "middle")
      .text(y2Label);
  }
}

// items: [{ label, color, type: "rect" | "line" | "dashed" | "linePoint" | "lineSquare" }]
function drawLegend(g, width, items) {
  const rowH = 20;
  const pad = 10;
  const swatchW = 18;
  const lg = g.append("g").attr("class", "legend");
  const bg = lg.append("rect").attr("class", "legend-bg").attr("rx", 3);

  const rows = lg
    .selectAll("g.legend-item")
    .data(items)
    .join("g")
    .attr("class", "legend-item")
    .attr("transform", (d, i) => `translate(${pad},${pad + rowH / 2 + i * rowH})`);

  rows.each(function (d) {
    drawLegendItem(d3.select(this), d, swatchW);
  });

  const maxText = d3.max(rows.select("text").nodes(), (n) => n.getComputedTextLength()) || 0;
  const w = pad * 2 + swatchW + 8 + maxText;
  const h = pad * 2 + items.length * rowH;
  bg.attr("width", w).attr("height", h);
  lg.attr("transform", `translate(${width - w - 4},4)`);
  return { width: w, height: h };
}

function drawLegendItem(r, d, swatchW) {
  if (d.type === "rect") {
    r.append("rect").attr("y", -6).attr("width", swatchW).attr("height", 12).attr("fill", d.color);
  } else {
    r.append("line").attr("x1", 0).attr("x2", swatchW)
      .attr("stroke", d.color).attr("stroke-width", 2)
      .attr("stroke-dasharray", d.type === "dashed" ? "4,3" : null);
    if (d.type === "linePoint") {
      r.append("circle").attr("cx", swatchW / 2).attr("r", 3).attr("fill", d.color);
    } else if (d.type === "lineSquare") {
      r.append("rect").attr("x", swatchW / 2 - 3.5).attr("y", -3.5)
        .attr("width", 7).attr("height", 7).attr("fill", d.color);
    }
  }
  r.append("text").attr("x", swatchW + 8).attr("dy", "0.35em").text(d.label);
}

const MIN_SEGMENT_LABEL_PX = 14;
const SEGMENT_LABEL_INSET = 12;

// Value labels near the bottom of each stacked segment (centered when the segment is short,
// skipped when too thin), plus optional totals above bars.
function drawSegmentLabels(g, series, x, y, fmt, colorFn, totalFn) {
  const cx = (d) => x(d.data.year) + x.bandwidth() / 2;
  series.forEach((s) => {
    const fill = colorFn(s.key);
    g.append("g").selectAll("text")
      .data(s.filter((d) => y(d[0]) - y(d[1]) >= MIN_SEGMENT_LABEL_PX && d[1] - d[0] > 0))
      .join("text")
      .attr("class", "segment-label")
      .attr("x", cx)
      .attr("y", (d) => {
        const bottom = y(d[0]);
        const top = y(d[1]);
        return bottom - top >= MIN_SEGMENT_LABEL_PX * 2 ? bottom - SEGMENT_LABEL_INSET : (bottom + top) / 2;
      })
      .attr("dy", "0.35em")
      .attr("fill", DARK_FILLS.has(fill) ? "#fff" : "#222")
      .text((d) => fmt(d[1] - d[0]));
  });
  if (totalFn) {
    const top = series[series.length - 1];
    g.append("g").selectAll("text").data(top).join("text")
      .attr("class", "bar-label total-label")
      .attr("x", cx)
      .attr("y", (d) => y(Math.max(d[1], totalFn(d.data))) - 5)
      .text((d) => fmt(totalFn(d.data)));
  }
}

// Line with point markers ("circle" or "square"); gaps where valueFn returns null.
function drawLinePoints(g, rows, cx, valueFn, scale, color, { dashed = false, shape = "circle" } = {}) {
  g.append("path")
    .datum(rows)
    .attr("fill", "none")
    .attr("stroke", color)
    .attr("stroke-width", 2)
    .attr("stroke-dasharray", dashed ? "5,3" : null)
    .attr("d", d3.line().defined((d) => valueFn(d) != null).x(cx).y((d) => scale(valueFn(d))));
  const points = rows.filter((d) => valueFn(d) != null);
  if (shape === "square") {
    const s = 7;
    g.append("g").selectAll("rect").data(points).join("rect")
      .attr("x", (d) => cx(d) - s / 2)
      .attr("y", (d) => scale(valueFn(d)) - s / 2)
      .attr("width", s)
      .attr("height", s)
      .attr("fill", color);
  } else {
    g.append("g").selectAll("circle").data(points).join("circle")
      .attr("cx", cx)
      .attr("cy", (d) => scale(valueFn(d)))
      .attr("r", 3)
      .attr("fill", color);
  }
}

// Dashed vertical line in the gap between two adjacent band-scale years.
function drawEraDivider(g, x, height, before = "2017", after = "2018") {
  if (x(before) == null || x(after) == null) return;
  const px = (x(before) + x.bandwidth() + x(after)) / 2;
  g.append("line")
    .attr("class", "era-divider")
    .attr("x1", px).attr("x2", px)
    .attr("y1", 0).attr("y2", height)
    .attr("stroke", P.grey)
    .attr("stroke-width", 1.5)
    .attr("stroke-dasharray", "5,4");
}

// Compound annual growth rate between two values `years` apart.
function cagr(start, end, years) {
  return (end / start) ** (1 / years) - 1;
}

// Headroom above the tallest value so the top-right legend has space.
const HEADROOM = 1.18;
const HEADROOM_LINES = 1.35;

// Domain multiplier that keeps the tallest value below a legend of n rows.
function headroomFor(nLegendItems, height) {
  const legendH = nLegendItems * 20 + 32;
  return Math.max(HEADROOM, 1 / Math.max(0.3, 1 - legendH / height));
}

// ---------------------------------------------------------------------------
// Charts
// ---------------------------------------------------------------------------
function renderSalesOverview(svg, data) {
  const cfg = CONFIG.salesOverview;
  const c = cfg.colors;
  const rows = data.production.filter((d) => d.totalCases != null);
  const ctx = setup(svg, { ...MARGIN, bottom: 124 });
  const { g, width, height } = ctx;

  const x = d3.scaleBand().domain(rows.map((d) => d.year)).range([0, width]).padding(0.25);
  const cx = (d) => x(d.year) + x.bandwidth() / 2;
  const y = d3.scaleLinear()
    .domain([0, d3.max(rows, (d) => d.totalCases) * HEADROOM_LINES]).nice()
    .range([height, 0]);
  const y2 = d3.scaleLinear()
    .domain([0, 10_000_000])
    .range([height, 0]);
  // Hidden scale: avg-per-case bars occupy at most the lower 40% of the plot.
  const avgKey = "avgRevenuePerCase";
  const yAvg = d3.scaleLinear()
    .domain([0, d3.max(rows, (d) => d[avgKey])])
    .range([height, height * 0.6]);

  drawGrid(g, y, width);

  const avgRows = rows.filter((d) => d[avgKey] != null);
  g.append("g").selectAll("rect").data(avgRows).join("rect")
    .attr("x", (d) => x(d.year))
    .attr("width", x.bandwidth())
    .attr("y", (d) => yAvg(d[avgKey]))
    .attr("height", (d) => height - yAvg(d[avgKey]))
    .attr("fill", c.avg);
  const rotateLabels = x.bandwidth() < 30;
  g.append("g").selectAll("text").data(avgRows).join("text")
    .attr("class", "bar-label")
    .attr("transform", (d) => {
      const ty = yAvg(d[avgKey]) - 4;
      return rotateLabels ? `translate(${cx(d)},${ty}) rotate(-90)` : `translate(${cx(d)},${ty})`;
    })
    .attr("dy", rotateLabels ? "0.35em" : null)
    .style("text-anchor", rotateLabels ? "start" : "middle")
    .text((d) => fmtMoney(d[avgKey]));

  drawEraDivider(g, x, height);

  drawAxes(g, { x, y, y2, width, height, yFormat: fmtInt, y2Format: fmtMoneyShort });
  const xAxisBox = g.select(".axis-x").node().getBBox();
  drawCagrBrackets(g, { x, avgRows, avgKey, top: height + xAxisBox.y + xAxisBox.height + 8, eras: CAGR_ERAS });

  drawLinePoints(g, rows, cx, (d) => d.totalCases, y, c.cases, { shape: "square" });
  drawLinePoints(g, rows, cx, (d) => d.netRevenue, y2, c.revenue);

  drawAxisLabels(g, ctx, cfg);
  drawLegend(g, width, [
    { label: "Total Cases Sold", color: c.cases, type: "lineSquare" },
    { label: "Total Net Revenue", color: c.revenue, type: "linePoint" },
    { label: "Avg Revenue per Case", color: c.avg, type: "rect" },
  ]);
}

const CAGR_ERAS = [["2005", "2017"], ["2018", "2026"]];

// Upward-ticked bracket under the x axis (at y = top) spanning each era, labelled with its price/case CAGR.
function drawCagrBrackets(g, { x, avgRows, avgKey, top, eras }) {
  const byYear = new Map(avgRows.map((d) => [d.year, d]));
  const tick = 5;
  const by = top + tick;
  eras.forEach(([from, to]) => {
    const a = byYear.get(from);
    const b = byYear.get(to);
    if (!a || !b) return;
    const x0 = x(from);
    const x1 = x(to) + x.bandwidth();
    const mid = (x0 + x1) / 2;
    const rate = cagr(a[avgKey], b[avgKey], +to - +from);

    const grp = g.append("g").attr("class", "cagr-bracket");
    grp.append("path")
      .attr("d", `M${x0},${by - tick}V${by}H${x1}V${by - tick}`)
      .attr("fill", "none")
      .attr("stroke", "#777")
      .attr("stroke-width", 1);
    grp.append("text")
      .attr("class", "cagr-label")
      .attr("x", mid)
      .attr("y", by + 15)
      .text(`Avg price/case CAGR: ${rate >= 0 ? "+" : ""}${fmtPct(rate)}`);
  });
}

function renderCasesSplit(svg, data) {
  const cfg = CONFIG.casesSplit;
  const c = cfg.colors;
  const rows = data.production
    .filter((d) => d.totalCases != null)
    .map((d) => ({
      year: d.year,
      wholesale: d.wholesaleCases || 0,
      dtc: d.dtcCases || 0,
      wholesaleRev: d.wholesaleNetRevenue,
      dtcRev: d.dtcRevenue,
      totalNet: d.netRevenue,
    }))
    .map((d) => ({ ...d, dtcShare: d.totalNet && d.dtcRev ? d.dtcRev / d.totalNet : null }));
  const ctx = setup(svg);
  const { g, width, height } = ctx;

  const keys = ["wholesale", "dtc"];
  const series = d3.stack().keys(keys)(rows);
  const x = d3.scaleBand().domain(rows.map((d) => d.year)).range([0, width]).padding(0.2);
  const cx = (d) => x(d.year) + x.bandwidth() / 2;
  const headroom = headroomFor(4, height);
  const y = d3.scaleLinear()
    .domain([0, d3.max(rows, (d) => d.wholesale + d.dtc) * headroom]).nice()
    .range([height, 0]);
  const y2 = d3.scaleLinear()
    .domain([0, d3.max(rows, (d) => Math.max(d.wholesaleRev || 0, d.dtcRev || 0)) * headroom]).nice()
    .range([height, 0]);

  drawGrid(g, y, width);
  g.append("g").selectAll("g").data(series).join("g")
    .attr("fill", (s) => c[s.key])
    .selectAll("rect").data((s) => s).join("rect")
    .attr("x", (d) => x(d.data.year))
    .attr("width", x.bandwidth())
    .attr("y", (d) => y(d[1]))
    .attr("height", (d) => y(d[0]) - y(d[1]));

  drawEraDivider(g, x, height);
  drawAxes(g, { x, y, y2, width, height, yFormat: fmtInt, y2Format: fmtMoneyShort });
  drawLinePoints(g, rows, cx, (d) => d.wholesaleRev, y2, c.wholesaleRev);
  drawLinePoints(g, rows, cx, (d) => d.dtcRev, y2, c.dtcRev);
  g.append("g").selectAll("text").data(rows.filter((d) => d.dtcShare != null)).join("text")
    .attr("class", "bar-label dtc-share-label")
    .attr("x", cx)
    .attr("y", (d) => y2(d.dtcRev) - 8)
    .style("fill", "#fff")
    .style("stroke", "none")
    .text((d) => d3.format(".0%")(d.dtcShare));
  drawAxisLabels(g, ctx, cfg);
  drawLegend(g, width, [
    { label: "Wholesale Cases", color: c.wholesale, type: "rect" },
    { label: "DTC Cases", color: c.dtc, type: "rect" },
    { label: "Wholesale Net Revenue", color: c.wholesaleRev, type: "linePoint" },
    { label: "DTC Net Revenue (% of Net Revenues)", color: c.dtcRev, type: "linePoint" },
  ]);
}

const CAPACITY_LABEL = "Total Capacity";

// Italic "Total Capacity: N t" label floating above each capacity box on a vertical leader line.
// Every leader has the same length: the shortest that lets each label clear its box top and the
// bar totals beneath it. Labels are centred on their box where possible, pushed right past the
// previous label, kept inside the plot and left of the legend (drawLegend's box sits at the top right).
function drawCapacityCallouts(g, { runs, rows, x, y, width, legend, color, leaderColor }) {
  const overlaps = (a, b) => a.x1 > b.x0 && a.x0 < b.x1 && a.top < b.bottom && a.bottom > b.top;
  const legendBox = { x0: width - legend.width - 4, x1: width - 4, top: 4, bottom: 4 + legend.height };
  // Top of each bar's total label (total labels sit ~5px above the bar, ~13px tall).
  const totalTop = (r) => y(r.inHouse + r.custom) - 18;
  const rowsUnder = (x0, x1) => rows.filter((r) => x(r.year) < x1 && x(r.year) + x.bandwidth() > x0);
  const minGap = 12;
  const gap = 6;
  const inset = 4;

  let prevRight = -Infinity;
  const callouts = runs.map((run) => {
    const label = g.append("text")
      .attr("class", "callout-label")
      .attr("fill", color)
      .attr("text-anchor", "middle")
      .text(`${CAPACITY_LABEL}: ${fmtInt(run.capacity)} t`);
    const w = label.node().getComputedTextLength();
    const boxTop = y(run.capacity);
    const clearance = (cx) => d3.min([boxTop, ...rowsUnder(cx - w / 2, cx + w / 2).map(totalTop)]);

    let lx = Math.min(Math.max((run.x0 + run.x1) / 2, w / 2, prevRight + gap + w / 2), width - w / 2);
    const box = (base) => ({ x0: lx - w / 2, x1: lx + w / 2, top: base - 13, bottom: base + 4 });
    if (overlaps(box(clearance(lx) - minGap), legendBox)) lx = legendBox.x0 - gap - w / 2;
    prevRight = lx + w / 2;

    const lineX = Math.min(Math.max(lx, run.x0 + inset), run.x1 - inset);
    // Leader ends at the box top, or just above a bar total poking above it at lineX.
    const endY = d3.min([boxTop, ...rowsUnder(lineX - 1, lineX + 1).map(totalTop)]) - 2;
    return { label, lx, lineX, endY, need: endY - (clearance(lx) - minGap) };
  });

  const leader = d3.max(callouts, (c) => c.need);
  callouts.forEach(({ label, lx, lineX, endY }) => {
    const bottom = endY - leader;
    label.attr("x", lx).attr("y", bottom - 4);
    g.append("line")
      .attr("class", "callout-leader")
      .attr("x1", lineX).attr("y1", bottom)
      .attr("x2", lineX).attr("y2", endY)
      .attr("stroke", leaderColor)
      .attr("stroke-width", 1);
  });
}

const UTIL_HIGH = 0.9;

function drawUtilizationLabels(g, { rows, x, width, height, margin, color, highColor }) {
  const xAxisBox = g.select(".axis-x").node().getBBox();
  const y = height + xAxisBox.y + xAxisBox.height + 26;
  const box = g.append("rect").attr("class", "util-box").attr("rx", 3);
  const labels = g.append("g");
  labels.selectAll("text")
    .data(rows.filter((d) => d.utilization != null))
    .join("text")
    .attr("class", "util-label")
    .attr("x", (d) => x(d.year) + x.bandwidth() / 2)
    .attr("y", y)
    .attr("fill", (d) => (d.utilization >= UTIL_HIGH ? highColor : color))
    .text((d) => d3.format(".0%")(d.utilization));
  labels.append("text")
    .attr("class", "axis-sublabel")
    .attr("x", -margin.left + 8)
    .attr("y", y)
    .text("Utilization Rate");

  const bb = labels.node().getBBox();
  const padX = 6;
  const padY = 4;
  box.attr("x", bb.x - padX)
    .attr("y", bb.y - padY)
    .attr("width", Math.max(bb.x + bb.width, width) - bb.x + padX * 2)
    .attr("height", bb.height + padY * 2);
}

function renderCrush(svg, data) {
  const cfg = CONFIG.crush;
  const c = cfg.colors;
  const rows = data.production
    .filter((d) => d.totalTons != null)
    .map((d) => ({
      year: d.year,
      inHouse: d.inHouseTons || 0,
      custom: d.customTons || 0,
      capacity: d.capacity,
    }))
    .map((d) => ({ ...d, utilization: d.capacity ? (d.inHouse + d.custom) / d.capacity : null }));
  const ctx = setup(svg, { ...MARGIN, bottom: 112 });
  const { g, width, height } = ctx;

  const keys = ["inHouse", "custom"];
  const series = d3.stack().keys(keys)(rows);
  const x = d3.scaleBand().domain(rows.map((d) => d.year)).range([0, width]).padding(0.25);
  const y = d3.scaleLinear()
    // Legend has 3 rows; the extra rows' worth of headroom leaves room for the floating capacity callouts.
    .domain([0, d3.max(rows, (d) => Math.max(d.capacity || 0, d.inHouse + d.custom)) * headroomFor(6, height)]).nice()
    .range([height, 0]);

  drawGrid(g, y, width);

  // Consecutive years with the same capacity merge into one box; a gap separates boxes where capacity changes.
  const runs = [];
  rows.forEach((d, i) => {
    if (d.capacity == null) return;
    const last = runs[runs.length - 1];
    if (last && last.capacity === d.capacity && last.end === i - 1) {
      last.end = i;
      last.lastYear = d.year;
    } else {
      runs.push({ capacity: d.capacity, start: i, end: i, firstYear: d.year, lastYear: d.year });
    }
  });
  const pad = (x.step() - x.bandwidth()) / 4;
  runs.forEach((r) => {
    r.x0 = x(r.firstYear) - pad;
    r.x1 = x(r.lastYear) + x.bandwidth() + pad;
  });
  g.append("g").selectAll("rect").data(runs).join("rect")
    .attr("x", (r) => r.x0)
    .attr("width", (r) => r.x1 - r.x0)
    .attr("y", (r) => y(r.capacity))
    .attr("height", (r) => height - y(r.capacity))
    .attr("fill", c.capacity);

  g.append("g").selectAll("g").data(series).join("g")
    .attr("fill", (s) => c[s.key])
    .selectAll("rect").data((s) => s).join("rect")
    .attr("x", (d) => x(d.data.year))
    .attr("width", x.bandwidth())
    .attr("y", (d) => y(d[1]))
    .attr("height", (d) => y(d[0]) - y(d[1]));

  drawSegmentLabels(g, series, x, y, fmtInt, (k) => c[k], (d) => d.inHouse + d.custom);
  drawEraDivider(g, x, height);

  drawAxes(g, { x, y, width, height, yFormat: fmtInt });
  drawUtilizationLabels(g, { rows, x, width, height, margin: ctx.margin, color: c.utilization, highColor: c.utilHigh });
  drawAxisLabels(g, ctx, cfg);
  const legend = drawLegend(g, width, [
    { label: "In-House Crush", color: c.inHouse, type: "rect" },
    { label: "Custom Crush", color: c.custom, type: "rect" },
    { label: CAPACITY_LABEL, color: c.capacity, type: "rect" },
  ]);
  drawCapacityCallouts(g, { runs, rows, x, y, width, legend, color: c.callout, leaderColor: c.leader });
}

// Zero-baseline streamgraph: stacked smoothed areas with a y axis from 0.
// labelFn maps a key to its legend label.
// proportional: each year fills the full height (share of that year's total), and the legend
// moves outside the plot on the right since there is no headroom for it.
const OUTSIDE_LEGEND_MARGIN = 250;

function renderStream(svg, cfg, { rows, keys, color, labelFn = (k) => k, proportional = false }) {
  const total = (d) => d3.sum(keys, (k) => d[k]);
  const ctx = setup(svg, proportional ? { ...MARGIN, right: OUTSIDE_LEGEND_MARGIN } : MARGIN);
  const { g, width, height } = ctx;

  const offset = proportional ? d3.stackOffsetExpand : d3.stackOffsetNone;
  const series = d3.stack().keys(keys).offset(offset).order(d3.stackOrderNone)(rows);
  const x = d3.scalePoint().domain(rows.map((d) => d.year)).range([0, width]).padding(0.5);
  const y = d3.scaleLinear()
    .domain([0, proportional ? 1 : d3.max(rows, total) * headroomFor(keys.length, height)]).nice()
    .range([height, 0]);

  drawGrid(g, y, width);

  // Flat caps extend the stream half a step past the first and last year.
  const cap = x.step() * 0.4;
  const capped = (s) => [
    { px: x(s[0].data.year) - cap, y0: s[0][0], y1: s[0][1] },
    ...s.map((d) => ({ px: x(d.data.year), y0: d[0], y1: d[1] })),
    { px: x(s[s.length - 1].data.year) + cap, y0: s[s.length - 1][0], y1: s[s.length - 1][1] },
  ];
  const area = d3.area()
    .curve(d3.curveMonotoneX)
    .x((d) => d.px)
    .y0((d) => y(d.y0))
    .y1((d) => y(d.y1));

  g.append("g").selectAll("path").data(series).join("path")
    .attr("fill", (s) => color(s.key))
    .attr("d", (s) => area(capped(s)));
  drawAxes(g, { x, y, width, height, yFormat: proportional ? d3.format(".0%") : fmtInt });
  drawAxisLabels(g, ctx, cfg);
  drawLegend(g, width, keys.slice().reverse()
    .map((k) => ({ label: labelFn(k), color: color(k), type: "rect" })));
  if (proportional) g.select(".legend").attr("transform", `translate(${width + 12},0)`);
}

// SKU keys arrive ranked largest first with "Other" last; that is also the stacking order
// (largest at the bottom, catch-all on top).
function renderOthersStream(svg, data) {
  const cfg = CONFIG.othersStream;
  const rows = data.skus;
  const keys = data.skuKeys.filter((k) => rows.some((d) => d[k] > 0));
  const color = d3.scaleOrdinal().domain(keys).range(cfg.colors);
  renderStream(svg, cfg, {
    rows,
    keys,
    color,
    proportional: true,
  });
}

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------
const RENDERERS = {
  "sales-overview": renderSalesOverview,
  "cases-split": renderCasesSplit,
  crush: renderCrush,
  "others-stream": renderOthersStream,
};

const DATA = window.REPORT_DATA;

function renderAll() {
  d3.selectAll(".chart-section").each(function () {
    const section = d3.select(this);
    RENDERERS[section.attr("data-chart")](section.select("svg.chart"), DATA);
  });
}

d3.select("#print-btn").on("click", () => window.print());

let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(renderAll, 150);
});

renderAll();
// Legend boxes are sized from text width, so re-measure once Montserrat is loaded.
document.fonts.ready.then(renderAll);
