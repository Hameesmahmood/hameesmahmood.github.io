// Interactive project charts. Each <figure data-chart> starts as a static SVG (the fallback without
// JavaScript); when it comes near the viewport, the trimmed ECharts bundle loads once and replaces
// the image with a live chart drawn in the site's own type and colours. Theme changes redraw it.
(() => {
  const figures = [...document.querySelectorAll('figure[data-chart]')];
  if (!figures.length || !('IntersectionObserver' in window)) return;

  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const charts = new Map();
  let library;

  const css = name => getComputedStyle(root).getPropertyValue(name).trim();
  const num = n => Math.round(n).toLocaleString('en');
  const compact = n => (n >= 1000 ? `${n / 1000}K` : String(n));

  function theme() {
    return {
      text: css('--text'), muted: css('--muted'), line: css('--line'), raised: css('--raised'),
      good: css('--chart-good'), warn: css('--chart-warn'), flow: css('--flow'),
      sans: css('--sans'), mono: css('--mono'),
    };
  }

  function base(t) {
    return {
      animation: !still,
      animationDuration: 900,
      animationEasing: 'cubicOut',
      textStyle: { fontFamily: t.sans, color: t.muted },
      tooltip: {
        trigger: 'axis',
        backgroundColor: t.raised,
        borderColor: t.line,
        borderWidth: 1,
        padding: [8, 10],
        textStyle: { color: t.text, fontFamily: t.sans, fontSize: 13 },
        extraCssText: 'box-shadow: 0 8px 24px rgba(0,0,0,.28); border-radius: 6px;',
        axisPointer: { type: 'line', lineStyle: { color: t.muted, width: 1, type: [3, 3] } },
      },
    };
  }

  const axisLabel = t => ({ color: t.muted, fontFamily: t.mono, fontSize: 11 });
  const row = (t, swatch, label, value) =>
    `<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;min-width:190px">` +
    `<span style="display:flex;gap:7px;align-items:center">${swatch ? `<i style="width:10px;height:2px;border-radius:1px;background:${swatch}"></i>` : ''}${label}</span>` +
    `<b style="font-family:${t.mono};font-weight:500">${value}</b></div>`;

  // Webhook Inbox: deliveries and the queue over a chaos run, with every SIGKILL marked on a rug.
  const chaos = {
    option(d, t) {
      const killsBy = s => d.killTimes.filter(k => k <= s).length;
      const peak = d.samples.reduce((a, b) => (b[2] > a[2] ? b : a));
      const last = d.samples[d.samples.length - 1];
      return {
        ...base(t),
        grid: { left: 46, right: 88, top: 34, bottom: 34 },
        xAxis: {
          type: 'value', min: 0, max: Math.ceil(last[0] / 25) * 25, interval: 25,
          axisLabel: { ...axisLabel(t), formatter: v => `${v}s` },
          axisLine: { lineStyle: { color: t.line } }, axisTick: { show: false }, splitLine: { show: false },
        },
        yAxis: {
          type: 'value', min: 0, max: d.events, interval: d.events / 4,
          axisLabel: { ...axisLabel(t), formatter: compact },
          splitLine: { lineStyle: { color: t.line, opacity: 0.6 } },
        },
        tooltip: {
          ...base(t).tooltip,
          formatter: ps => {
            const s = ps[0].value[0];
            return `<div style="font-family:${t.mono};color:${t.muted};font-size:12px;margin-bottom:6px">${s.toFixed(1)} s into the run</div>` +
              row(t, t.good, 'Delivered', num(ps[0].value[1])) +
              row(t, t.warn, 'Waiting', num(ps[1].value[1])) +
              row(t, t.muted, 'Workers killed so far', killsBy(s));
          },
        },
        series: [
          {
            name: 'Delivered', type: 'line', showSymbol: false, smooth: 0.15,
            data: d.samples.map(s => [s[0], s[1]]),
            lineStyle: { color: t.good, width: 2 }, itemStyle: { color: t.good },
            areaStyle: { color: t.good, opacity: 0.1 },
            endLabel: {
              show: true, distance: 8, color: t.text, fontFamily: t.sans, fontSize: 12, lineHeight: 15,
              formatter: () => `{v|${num(last[1])}}\n{l|delivered}`,
              rich: { v: { fontFamily: t.mono, fontWeight: 500, color: t.text, fontSize: 12 }, l: { color: t.muted, fontSize: 11 } },
            },
          },
          {
            name: 'Waiting', type: 'line', showSymbol: false, smooth: 0.15,
            data: d.samples.map(s => [s[0], s[2]]),
            lineStyle: { color: t.warn, width: 2 }, itemStyle: { color: t.warn },
            areaStyle: { color: t.warn, opacity: 0.08 },
            markPoint: {
              symbol: 'circle', symbolSize: 7, silent: true, animation: false,
              itemStyle: { color: t.warn, borderColor: t.raised, borderWidth: 2 },
              data: [{ coord: [peak[0], peak[2]] }],
              label: {
                // Below-right of the peak, inside the queue's shaded area: above it is the kill rug, and
                // the line falls away to the right, so this is the clear spot.
                show: true, position: [16, 26], color: t.text, fontSize: 12, lineHeight: 15,
                formatter: `{v|${num(peak[2])}} waiting\n{l|at the peak, ${peak[0]}s in}`,
                rich: { v: { fontFamily: t.mono, fontWeight: 500, color: t.text }, l: { color: t.muted, fontSize: 11 } },
              },
            },
          },
        ],
      };
    },
    // The kill rug sits above the plot, so it's drawn after the axes exist.
    decorate(chart, d, t) {
      const y = 14;
      const ticks = d.killTimes.map(k => {
        const x = chart.convertToPixel({ xAxisIndex: 0 }, k);
        return { type: 'line', silent: true, shape: { x1: x, y1: y, x2: x, y2: y + 10 }, style: { stroke: t.muted, lineWidth: 1.5, lineCap: 'round' } };
      });
      const x0 = chart.convertToPixel({ xAxisIndex: 0 }, 0);
      chart.setOption({
        graphic: [
          { type: 'text', silent: true, left: x0 - 46, top: y - 1, style: { text: 'kills', fill: t.muted, font: `11px ${t.mono}` } },
          ...ticks,
        ],
      }, { replaceMerge: ['graphic'] });
    },
  };

  // Crash-safe batch: throughput against chunk size, on a log scale, with the default marked.
  const bench = {
    option(d, t) {
      const pts = d.results;
      const top = Math.max(...pts.map(p => p[3]));
      const step = 3000;
      const def = pts.find(p => p[0] === d.defaultChunk);
      const first = pts[0], last = pts[pts.length - 1];
      const label = (pos, valueText, note, align = 'left') => ({
        show: true, position: pos, align, distance: 10, color: t.text, fontSize: 12, lineHeight: 15,
        formatter: `{v|${valueText}}\n{l|${note}}`,
        rich: { v: { fontFamily: t.mono, fontWeight: 500, color: t.text }, l: { color: t.muted, fontSize: 11 } },
      });
      return {
        ...base(t),
        grid: { left: 46, right: 30, top: 34, bottom: 34 },
        xAxis: {
          type: 'log', logBase: 10, min: 0.7, max: 7500,
          // The axis runs a little past 1 and 5,000 so the end points aren't clipped; don't label the padding.
          axisLabel: { ...axisLabel(t), formatter: v => num(v), showMinLabel: false, showMaxLabel: false },
          axisLine: { lineStyle: { color: t.line } }, axisTick: { show: false }, splitLine: { show: false },
        },
        yAxis: {
          type: 'value', min: 0, max: Math.ceil(top / step) * step, interval: step,
          axisLabel: { ...axisLabel(t), formatter: compact },
          splitLine: { lineStyle: { color: t.line, opacity: 0.6 } },
        },
        tooltip: {
          ...base(t).tooltip,
          trigger: 'item',
          formatter: p => {
            const r = pts[p.dataIndex];
            return `<div style="font-family:${t.mono};color:${t.muted};font-size:12px;margin-bottom:6px">${num(r[0])} rows per chunk${r[0] === d.defaultChunk ? ' · the default' : ''}</div>` +
              row(t, null, 'Rows per second', num(r[1])) +
              row(t, null, 'Transactions', num(r[4])) +
              row(t, null, `Runs (${d.repeats})`, `${num(r[2])}–${num(r[3])}`);
          },
        },
        series: [{
          type: 'line', smooth: false, symbol: 'circle', symbolSize: 7,
          data: pts.map(p => ({
            value: [p[0], p[1]],
            itemStyle: p === def
              ? { color: t.warn, borderColor: t.raised, borderWidth: 2 }
              : { color: t.flow, borderColor: t.raised, borderWidth: 2 },
            symbolSize: p === def ? 11 : 7,
            // The line rises left to right, so labels sit above-right of the first point and
            // below-right of the default, where the line leaves room.
            label: p === first ? label([10, -44], `${num(p[1])} rows/s`, '1 per chunk')
              : p === def ? label([14, 4], `${num(p[1])} rows/s`, '500, the default')
              // Right-aligned to the last point, so it never runs off a narrow card.
              : p === last ? label([4, -40], `${num(p[1])} rows/s`, '5,000, fastest tested', 'right')
              : { show: false },
          })),
          lineStyle: { color: t.flow, width: 2 },
          emphasis: { scale: 1.4 },
          labelLayout: { hideOverlap: false },
        }],
      };
    },
  };

  // Scaling ladder: the capacity each step sustains, on a log scale, with the steps that repeated runs
  // can't tell apart grouped in one band. Each step's tooltip says what ran out.
  const ladder = {
    option(d, t) {
      const rate = n => (n < 10 ? n.toFixed(1) : num(n));
      const shown = d.steps.filter(s => s.step < d.plateau.from).map(s => s.step);
      return {
        ...base(t),
        grid: { left: 46, right: 18, top: 18, bottom: 50 },
        xAxis: {
          type: 'category', data: d.steps.map(s => s.short),
          axisLabel: {
            interval: 0, lineHeight: 15, margin: 12,
            formatter: (v, i) => `{s|${i}}\n{n|${v}}`,
            rich: { s: { fontFamily: t.mono, fontSize: 11, color: t.muted }, n: { fontFamily: t.sans, fontSize: 11, color: t.text } },
          },
          axisLine: { lineStyle: { color: t.line } }, axisTick: { show: false },
        },
        yAxis: {
          type: 'log', logBase: 10, min: 1, max: 10000,
          axisLabel: { ...axisLabel(t), formatter: v => compact(v) },
          splitLine: { lineStyle: { color: t.line, opacity: 0.6 } },
        },
        tooltip: {
          ...base(t).tooltip,
          axisPointer: { type: 'shadow', shadowStyle: { color: t.flow, opacity: 0.06 } },
          formatter: ps => {
            const s = d.steps[ps[0].dataIndex];
            return `<div style="font-family:${t.mono};color:${t.muted};font-size:12px;margin-bottom:6px">Step ${s.step} · ${s.name}</div>` +
              row(t, null, 'Capacity, one search', `${rate(s.capacity)}/s`) +
              (s.repeats ? row(t, null, 'Passed 2 of 3 repeats', `${num(s.repeats[0])}/s`) + row(t, null, 'Failed every repeat', `${num(s.repeats[1])}/s`) : '') +
              row(t, null, 'One request, median', `${s.p50 < 10 ? s.p50.toFixed(1) : num(s.p50)} ms`) +
              `<div style="color:${t.muted};font-size:12px;line-height:1.4;margin-top:8px;max-width:230px;white-space:normal">Ran out: ${s.ranOut}</div>`;
          },
        },
        series: [{
          type: 'line', symbol: 'circle', symbolSize: 8,
          data: d.steps.map(s => ({
            value: s.capacity,
            // Beside each point, on the side the line leaves free: it climbs steeply out of step 0
            // and into steps 1 and 2, so step 0's label goes right and the next two go left.
            label: shown.includes(s.step)
              ? { show: true, position: s.step === 0 ? 'right' : 'left', distance: 10, color: t.text, fontFamily: t.mono, fontWeight: 500, fontSize: 12, formatter: rate(s.capacity) }
              : { show: false },
          })),
          lineStyle: { color: t.flow, width: 2 },
          itemStyle: { color: t.flow, borderColor: t.raised, borderWidth: 2 },
          emphasis: { scale: 1.3 },
        }],
      };
    },
    // The band behind steps 3 to 5 needs pixel positions, so it's drawn once the axes exist.
    decorate(chart, d, t) {
      const at = i => chart.convertToPixel({ xAxisIndex: 0 }, d.steps[i].short);
      const band = at(1) - at(0);
      const left = at(d.plateau.from) - band / 2 + 3;
      const right = at(d.plateau.to) + band / 2 - 3;
      const top = chart.convertToPixel({ yAxisIndex: 0 }, 10000);
      const bottom = chart.convertToPixel({ yAxisIndex: 0 }, 1);
      // On a phone a step's column is about 50 px, so the names drop a size.
      chart.setOption({ xAxis: { axisLabel: { rich: { n: { fontSize: band < 64 ? 10 : 11 } } } } });
      chart.setOption({
        graphic: [
          {
            type: 'rect', silent: true, z: -1,
            shape: { x: left, y: top, width: right - left, height: bottom - top, r: 4 },
            style: { fill: t.flow, opacity: 0.07 },
          },
          {
            // Low in the band: the three points sit near its top.
            type: 'text', silent: true, left: left + 12, top: bottom - 44,
            style: {
              text: `{v|about ${num(d.plateau.about)}/s}\n{l|within noise}`,
              rich: {
                v: { fontFamily: t.mono, fontWeight: 500, fontSize: 12, fill: t.text, lineHeight: 16 },
                l: { fontFamily: t.sans, fontSize: 11, fill: t.muted, lineHeight: 15 },
              },
            },
          },
        ],
      }, { replaceMerge: ['graphic'] });
    },
  };

  // Extraction evals: field accuracy on the test and unseen sets, one row per method, with the cost per
  // 1,000 invoices beside each row. Dots only: a line series with its line hidden, so the trimmed
  // bundle needs no scatter chart.
  const evals = {
    option(d, t) {
      const rows = [...d.rows].reverse(); // a category axis runs bottom-up; the first row goes on top
      const pct = v => `${(v * 100).toFixed(1)}%`;
      // Test above the row's centre, unseen below: at 100% the two would otherwise sit on top of each other.
      const dots = (key, color, offset) => ({
        name: key, type: 'line', showSymbol: true, symbol: 'circle', symbolSize: 9, symbolOffset: [0, offset],
        lineStyle: { opacity: 0 }, itemStyle: { color, borderColor: t.raised, borderWidth: 2 },
        emphasis: { scale: 1.3 },
        data: rows.map(r => ({
          value: r[key] == null ? null : [r[key], r.label],
          // The rules are the only row whose dots sit apart enough to label.
          label: r === rows[rows.length - 1]
            ? { show: true, position: 'right', distance: 8, offset: [0, offset], color: t.text, fontFamily: t.mono, fontSize: 11, formatter: pct(r[key]) }
            : { show: false },
        })),
      });
      return {
        ...base(t),
        grid: { left: 150, right: 78, top: 30, bottom: 30 },
        legend: undefined,
        xAxis: {
          type: 'value', min: 0.3, max: 1, interval: 0.1,
          axisLabel: { ...axisLabel(t), formatter: v => `${Math.round(v * 100)}%` },
          splitLine: { lineStyle: { color: t.line, opacity: 0.6 } },
        },
        yAxis: {
          type: 'category', data: rows.map(r => r.label),
          axisLabel: { color: t.text, fontFamily: t.sans, fontSize: 12 },
          axisLine: { show: false }, axisTick: { show: false },
        },
        tooltip: {
          ...base(t).tooltip,
          trigger: 'axis',
          axisPointer: { type: 'shadow', shadowStyle: { color: t.flow, opacity: 0.06 } },
          formatter: ps => {
            const r = rows[ps[0].dataIndex];
            const cost = r.costNote ?? `$${r.cost.toFixed(2)}`;
            return `<div style="font-family:${t.mono};color:${t.muted};font-size:12px;margin-bottom:6px">${r.label}</div>` +
              row(t, t.flow, `Test (${d.testCount} invoices)`, r.test == null ? 'not run' : pct(r.test)) +
              row(t, t.warn, `Unseen (${d.unseenCount} invoices)`, pct(r.unseen)) +
              row(t, null, 'Cost per 1,000 unseen', cost) +
              (r.p50 != null ? row(t, null, 'Latency p50 / p95', `${r.p50.toFixed(1)} s / ${r.p95.toFixed(1)} s`) : '');
          },
        },
        series: [dots('test', t.flow, -5), dots('unseen', t.warn, 5)],
      };
    },
    // The legend and the cost column need pixel positions, so they're drawn once the axes exist.
    decorate(chart, d, t) {
      const rows = [...d.rows].reverse();
      const narrow = chart.getWidth() < 520;
      const short = label => label.replace(/^Claude /, '').replace('Gemini 3.5 ', 'Gemini ').replace(', no LLM', '');
      // "free tier" doesn't fit beside a phone-width plot, and a row that costs nothing reads "$0".
      const costText = r => {
        if (r.costNote) return narrow ? 'free' : r.costNote;
        return r.cost === 0 ? '$0' : `$${r.cost.toFixed(2)}`;
      };
      chart.setOption({
        grid: { left: narrow ? 92 : 150, right: narrow ? 62 : 78, top: narrow ? 46 : 30 },
        xAxis: { interval: narrow ? 0.35 : 0.1 },
        yAxis: { axisLabel: { formatter: narrow ? short : null } },
      });
      const right = chart.getWidth() - (narrow ? 56 : 70);
      const legendX = narrow ? 8 : 150;
      const key = (x, color, text) => [
        { type: 'circle', silent: true, shape: { cx: x, cy: 12, r: 4.5 }, style: { fill: color } },
        { type: 'text', silent: true, left: x + 9, top: 5, style: { text, fill: t.muted, font: `11px ${t.sans}` } },
      ];
      chart.setOption({
        graphic: [
          ...key(legendX, t.flow, 'test set'),
          ...key(legendX + 72, t.warn, 'unseen set'),
          { type: 'text', silent: true, left: right, top: narrow ? 26 : 5,
            style: { text: 'cost / 1,000', fill: t.muted, font: `11px ${t.sans}` } },
          ...rows.map(r => ({
            type: 'text', silent: true, left: right,
            top: chart.convertToPixel({ yAxisIndex: 0 }, r.label) - 7,
            style: { text: costText(r), fill: t.text, font: `12px ${t.mono}` },
          })),
        ],
      }, { replaceMerge: ['graphic'] });
    },
  };

  // LLM gateway: the median time to a stream's first token, each second, while the primary provider
  // hangs from 30 to 60 s, with fallback alone and with the circuit breaker. Success for all three modes
  // is in the tooltip; the outage band and the line labels are drawn once the axes exist.
  const gateway = {
    option(d, t) {
      const ms = v => (v == null ? 'no answer' : `${num(v)} ms`);
      const pct = v => (v == null ? '–' : `${Math.round(v * 100)}%`);
      const line = (i, color) => ({
        type: 'line', showSymbol: false, smooth: false, connectNulls: false,
        data: d.seconds.map(s => [s[0] + 0.5, s[i]]),
        lineStyle: { color, width: 2 }, itemStyle: { color },
        emphasis: { lineStyle: { width: 2 } },
      });
      return {
        ...base(t),
        grid: { left: 54, right: 18, top: 30, bottom: 34 },
        xAxis: {
          type: 'value', min: 0, max: 90, interval: 15,
          axisLabel: { ...axisLabel(t), formatter: v => `${v}s` },
          axisLine: { lineStyle: { color: t.line } }, axisTick: { show: false }, splitLine: { show: false },
        },
        yAxis: {
          type: 'value', min: 0, max: 1400, interval: 500,
          axisLabel: { ...axisLabel(t), formatter: v => `${num(v)}` },
          splitLine: { lineStyle: { color: t.line, opacity: 0.6 } },
        },
        tooltip: {
          ...base(t).tooltip,
          formatter: ps => {
            const s = d.seconds[ps[0].dataIndex];
            const down = s[0] >= d.outage[0] && s[0] < d.outage[1];
            return `<div style="font-family:${t.mono};color:${t.muted};font-size:12px;margin-bottom:6px">${s[0]}–${s[0] + 1} s${down ? ' · primary hanging' : ''}</div>` +
              row(t, t.warn, 'First token, fallback alone', ms(s[1])) +
              row(t, t.good, 'First token, with the breaker', ms(s[2])) +
              `<div style="font-family:${t.mono};color:${t.muted};font-size:12px;margin:8px 0 4px">Requests that succeeded</div>` +
              row(t, null, 'No fallback', pct(s[3])) +
              row(t, null, 'Fallback alone', pct(s[4])) +
              row(t, null, 'With the breaker', pct(s[5]));
          },
        },
        series: [line(1, t.warn), line(2, t.good)],
      };
    },
    decorate(chart, d, t) {
      const x = s => chart.convertToPixel({ xAxisIndex: 0 }, s);
      const y = v => chart.convertToPixel({ yAxisIndex: 0 }, v);
      const left = x(d.outage[0]), right = x(d.outage[1]), mid = (left + right) / 2;
      const top = y(1400), bottom = y(0);
      // Centred on the band with x and align: `left` would place the text's left edge there instead.
      const note = (yy, value, text) => ({
        type: 'text', silent: true, x: mid, y: yy,
        style: {
          text: `{v|${value}}\n{l|${text}}`, align: 'center',
          rich: {
            v: { fontFamily: t.mono, fontWeight: 500, fontSize: 12, fill: t.text, lineHeight: 15, align: 'center' },
            l: { fontFamily: t.sans, fontSize: 11, fill: t.muted, lineHeight: 14, align: 'center' },
          },
        },
      });
      chart.setOption({
        graphic: [
          { type: 'rect', silent: true, z: -1, shape: { x: left, y: top, width: right - left, height: bottom - top, r: 4 }, style: { fill: t.flow, opacity: 0.07 } },
          // Mid-band, between the two lines, which both run flat through the outage.
          { type: 'text', silent: true, x: mid, y: y(650), style: { text: 'primary hanging', align: 'center', fill: t.muted, font: `11px ${t.sans}` } },
          note(y(d.outageTtft.fallback) - 36, `${num(d.outageTtft.fallback)} ms`, 'fallback alone'),
          note(y(d.outageTtft.breaker) - 36, `${num(d.outageTtft.breaker)} ms`, 'with the breaker'),
        ],
      }, { replaceMerge: ['graphic'] });
    },
  };

  const kinds = { chaos, bench, ladder, evals, gateway };

  async function render(figure, animate) {
    const kind = kinds[figure.dataset.chart];
    const entry = charts.get(figure) ?? { data: await (await fetch(figure.dataset.src)).json() };
    const t = theme();
    if (!entry.chart) {
      const plot = figure.querySelector('.chart-plot');
      plot.replaceChildren();
      entry.chart = library.init(plot, null, { renderer: 'svg' });
      new ResizeObserver(() => { entry.chart.resize(); kind.decorate?.(entry.chart, entry.data, theme()); }).observe(plot);
      figure.classList.add('live');
    }
    const option = kind.option(entry.data, t);
    if (!animate) option.animation = false;
    entry.chart.setOption(option, true);
    entry.chart.setOption({ aria: { enabled: true, label: { description: figure.querySelector('.chart-plot').getAttribute('aria-label') } } });
    kind.decorate?.(entry.chart, entry.data, t);
    charts.set(figure, entry);
  }

  function load() {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'assets/js/echarts.min.js';
      s.onload = () => resolve(window.echarts);
      s.onerror = reject;
      document.head.append(s);
    });
  }

  const seen = new IntersectionObserver(async entries => {
    const visible = entries.filter(e => e.isIntersecting).map(e => e.target);
    if (!visible.length) return;
    visible.forEach(f => seen.unobserve(f));
    try {
      library ??= await load();
      for (const f of visible) await render(f, true);
    } catch (e) {
      // The static SVG stays in place; nothing else depends on the chart.
    }
  }, { rootMargin: '300px 0px' });
  figures.forEach(f => seen.observe(f));

  // The theme toggle flips data-theme on <html>; redraw in the new colours without replaying the entrance.
  new MutationObserver(() => {
    for (const f of charts.keys()) render(f, false);
  }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
})();
