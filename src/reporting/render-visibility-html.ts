import type { VisibilityReport } from "./build-visibility-report";

function formatDate(value: string | null): string {
  if (!value) {
    return "N/A";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return (
    new Intl.DateTimeFormat("es-MX", {
      timeZone: "America/Mexico_City",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).format(date) + " (GMT-6)"
  );
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character]!;
  });
}

export function renderVisibilityHtml(report: VisibilityReport): string {
  const positionChange =
    report.change.positionChange === null
      ? "N/A"
      : report.change.positionChange > 0
        ? `+${report.change.positionChange}`
        : String(report.change.positionChange);

  const latestStatus =
    report.latest.status === "success"
      ? "Encontrado"
      : report.latest.status === "not_found"
        ? "No encontrado en resultados consultados"
        : report.latest.status === "unresolved"
          ? "Posición no verificable"
          : report.latest.status === "blocked"
            ? "Medición bloqueada"
            : "Sin dato";

  const latestPosition =
    report.latest.position !== null
      ? `#${report.latest.position}`
      : report.latest.status === "not_found"
        ? "Sin ranking"
        : report.latest.status === "unresolved"
          ? "No verificable"
          : report.latest.status === "blocked"
            ? "Medición bloqueada"
            : "Sin mediciones";

  const baselinePosition =
    report.baseline.position !== null
      ? `#${report.baseline.position}`
      : report.baseline.status === "not_found"
        ? "Sin ranking"
        : "Sin dato";

  const baselineDescription =
    report.baseline.status === "blocked"
      ? "Primera medición bloqueada"
      : report.baseline.status === "not_found"
        ? "No encontrado en la medición inicial"
        : report.baseline.status === "success"
          ? "Encontrado en la medición inicial"
          : "Sin medición inicial";

  const technicalSeo = report.technicalSeo;

  const technicalPassed = technicalSeo?.passed ?? 0;

  const technicalTotal = technicalSeo?.total ?? 0;

  const technicalChecks = technicalSeo?.checks ?? [];

  const technicalBlockedCount = technicalChecks.filter(
    (check) => check.status === "blocked",
  ).length;

  const technicalFailedCount = technicalChecks.filter(
    (check) => !check.passed && check.status !== "blocked",
  ).length;

  const technicalAuditDate = technicalSeo?.checkedAt
    ? formatDate(technicalSeo.checkedAt)
    : null;

  const technicalStatusText =
    technicalSeo === null
      ? "Sin revisión disponible"
      : technicalBlockedCount > 0 && technicalFailedCount > 0
        ? `${technicalFailedCount} fallidas · ${technicalBlockedCount} bloqueadas`
        : technicalBlockedCount > 0
          ? `${technicalBlockedCount} verificaciones bloqueadas (HTTP 429)`
          : technicalFailedCount > 0
            ? `${technicalFailedCount} verificaciones fallidas`
            : "Todas las verificaciones correctas";

  const baselineDate = formatDate(report.baseline.checkedAt);

  const latestDate = formatDate(report.latest.checkedAt);

  const keywordSummaries = report.keywordSummaries ?? [];

  const brandRanking = keywordSummaries.find(
    (summary) =>
      summary.query === "hotel casa malva" &&
      summary.latest.status === "success" &&
      summary.latest.position !== null,
  );

  const primarySearchConsoleQuery = report.searchConsole?.queries.find(
    (query) => query.query === report.keyword,
  );

  const coverageText =
    report.latest.resultsReviewed != null
      ? `${report.latest.resultsReviewed} resultados únicos revisados`
      : "Sin cobertura registrada";

  const searchLimitText =
    report.latest.searchLimit != null
      ? `Límite de búsqueda: primeras ${report.latest.searchLimit} posiciones`
      : "Límite de búsqueda no registrado";

  const pagesText =
    report.latest.pagesReviewed != null
      ? `${report.latest.pagesReviewed} páginas con resultados`
      : "Sin páginas registradas";

  const readingText =
    report.latest.status === "success"
      ? `El sitio oficial fue encontrado en la posición #${report.latest.position}. ${searchLimitText}.`
      : report.latest.status === "not_found"
        ? `El sitio oficial no apareció en los resultados consultados. ${searchLimitText}.`
        : "No hay una medición válida disponible.";

  const attemptWarning =
    report.latestAttempt?.status === "error" ||
    report.latestAttempt?.status === "blocked" ||
    report.latestAttempt?.status === "unresolved"
      ? `Último intento sin medición válida: ${formatDate(
          report.latestAttempt.checkedAt,
        )}. ${
          report.latestAttempt.status === "unresolved"
            ? "Posición no verificable."
            : "La consulta falló o fue bloqueada."
        } Se muestra la última medición válida disponible.`
      : "";

  const technicalHistory = report.technicalSeoHistory ?? [];

  const technicalHistoryChart =
    technicalHistory.length > 0
      ? technicalHistory
          .map((audit) => {
            const passed = audit.checks.filter((check) => check.passed).length;

            const blocked = audit.checks.filter(
              (check) => check.status === "blocked",
            ).length;

            const failed = audit.checks.filter(
              (check) => !check.passed && check.status !== "blocked",
            ).length;

            const total = audit.total || audit.checks.length;

            const passedWidth = total > 0 ? (passed / total) * 100 : 0;

            const failedWidth = total > 0 ? (failed / total) * 100 : 0;

            const blockedWidth = total > 0 ? (blocked / total) * 100 : 0;

            return `
            <div class="technical-chart-row">
              <time
                class="technical-chart-date"
                datetime="${escapeHtml(audit.checkedAt)}"
              >
                ${escapeHtml(formatDate(audit.checkedAt))}
              </time>

              <div
                class="technical-chart-bar"
                role="img"
                aria-label="${passed} aprobadas, ${failed} fallidas, ${blocked} bloqueadas"
              >
                ${
                  passed > 0
                    ? `<span class="technical-chart-segment technical-chart-passed" style="width: ${passedWidth}%"></span>`
                    : ""
                }
                ${
                  failed > 0
                    ? `<span class="technical-chart-segment technical-chart-failed" style="width: ${failedWidth}%"></span>`
                    : ""
                }
                ${
                  blocked > 0
                    ? `<span class="technical-chart-segment technical-chart-blocked" style="width: ${blockedWidth}%"></span>`
                    : ""
                }
              </div>

              <span class="technical-chart-count">
                ${passed}/${total}
              </span>
            </div>
          `;
          })
          .join("")
      : "";

  return `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8" />

    <meta
        name="viewport"
        content="width=device-width, initial-scale=1.0"
    />

    <title>
        ${report.siteName} - SEO Monitor
    </title>

    <style>
        * {
            box-sizing: border-box;
        }

        :root {
            --text: #292524;
            --muted: #746b66;

            --glass:
                #ffffff;

            --border:
                #e7e1dc;

            --success:
                #26734d;

            --warning:
                #a46b18;

            --shadow:
                0 18px 60px
                rgba(61, 42, 31, 0.08);
        }

        html {
            min-height: 100%;
        }

        body {
            margin: 0;

            min-height: 100vh;

            color:
                var(--text);

            font-family:
                Inter,
                -apple-system,
                BlinkMacSystemFont,
                "Segoe UI",
                sans-serif;

            background:
                #f4f1ed;
        }

        .container {
            position:
                relative;

            z-index: 1;

            max-width:
                1180px;

            margin:
                0 auto;

            padding:
                54px 26px 70px;
        }

        .hero {
            position:
                relative;

            padding:
                28px 30px;

            margin-bottom:
                22px;

            overflow:
                hidden;

            border-radius:
                26px;

            background:
                #ffffff;

            border:
                1px solid
                var(--border);

            box-shadow:
                var(--shadow);
        }

        .hero > * {
            position:
                relative;

            z-index: 1;
        }

        .eyebrow {
            text-transform:
                uppercase;

            letter-spacing:
                0.18em;

            font-size:
                11px;

            font-weight:
                750;

            color:
                #816f7f;
        }

        h1 {
            margin:
                9px 0 7px;

            font-size:
                clamp(
                    31px,
                    5vw,
                    47px
                );

            line-height:
                1.05;

            letter-spacing:
                -0.035em;
        }

        .subtitle {
            margin:
                0;

            color:
                var(--muted);

            font-size:
                15px;
        }

        .grid {
            display:
                grid;

            grid-template-columns:
                repeat(
                    4,
                    minmax(0, 1fr)
                );

            gap:
                16px;

            margin-bottom:
                28px;
        }

        .summary-grid {
            grid-template-columns:
                repeat(
                    4,
                    minmax(0, 1fr)
                );
        }
        
        .summary-grid > .brand-ranking-card {
    grid-column: 1 / -1;
}
        .comparison-grid {
            grid-template-columns:
                repeat(
                    4,
                    minmax(0, 1fr)
                );
        }

        .technical-audit-date {
    margin-top: 10px;
    color: #837873;
    font-size: 12px;
    line-height: 1.5;
}
        .card {
            position:
                relative;

            overflow:
                hidden;

            padding:
                23px;

            border-radius:
                22px;

            background:
                var(--glass);

            border:
                1px solid
                var(--border);

            box-shadow:
                var(--shadow);
        }

        .label {
            font-size:
                12px;

            font-weight:
                650;

            text-transform:
                uppercase;

            letter-spacing:
                0.06em;

            color:
                #837873;

            margin-bottom:
                10px;
        }

        .metric {
            font-size:
                32px;

            font-weight:
                750;

            line-height:
                1.1;

            letter-spacing:
                -0.035em;

            margin-bottom:
                8px;
        }

        .status-ok {
            color:
                var(--success);
        }

        .status-warning {
            color:
                var(--warning);
        }

        .status-muted {
            color:
                #6d6763;
        }

        .details {
            font-size:
                14px;

            color:
                #655d58;

            line-height:
                1.75;
        }

        .section-title {
            margin:
                34px 3px 14px;

            font-size:
                21px;

            letter-spacing:
                -0.025em;
        }

        .keyword {
            font-size:
                22px;

            font-weight:
                730;

            letter-spacing:
                -0.025em;

            margin-bottom:
                17px;
        }

        .serp-layout {
            display:
                grid;

            grid-template-columns:
                1.4fr 0.8fr;

            gap:
                16px;
        }

        .data-grid {
            display:
                grid;

            grid-template-columns:
                repeat(
                    2,
                    minmax(0, 1fr)
                );

            gap:
                13px 22px;

            margin-top:
                18px;
        }

        .datum {
            padding-top:
                12px;

            border-top:
                1px solid
                rgba(
                    97,
                    82,
                    73,
                    0.10
                );
        }

        .datum-name {
            font-size:
                11px;

            text-transform:
                uppercase;

            letter-spacing:
                0.07em;

            color:
                #8c817b;

            margin-bottom:
                4px;
        }

        .datum-value {
            font-size:
                14px;

            font-weight:
                620;
        }

        .check-list {
            list-style:
                none;

            padding:
                0;

            margin:
                0;

            display:
                grid;

            grid-template-columns:
                repeat(
                    4,
                    minmax(0, 1fr)
                );

            gap:
                12px;
        }

        
/* Espaciado compacto del estado técnico */
.check-list {
    margin-bottom: 12px;
}

/* Contenedor del historial técnico */
.technical-history-card {
    padding: 16px 20px;
    margin: 0;
}

/* Desplegable del historial técnico */
.technical-history {
    margin-top: 0;
}

.technical-history summary {
    padding: 0;
    line-height: 1.5;
}

/* Gráfica de evolución de auditorías técnicas */
.technical-chart-card {
    padding: 18px 20px;
    margin: 16px 0;
}

.technical-chart-title {
    font-size: 15px;
    font-weight: 650;
    margin-bottom: 16px;
}

.technical-chart-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    margin-bottom: 18px;
    font-size: 12px;
    color: var(--muted);
}

.technical-legend-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}

.technical-legend-dot {
    width: 9px;
    height: 9px;
    border-radius: 3px;
}

.technical-chart-row {
    display: grid;
    grid-template-columns: 105px minmax(0, 1fr) 48px;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
}

.technical-chart-date {
    font-size: 11px;
    color: var(--muted);
}

.technical-chart-bar {
    display: flex;
    width: 100%;
    height: 13px;
    overflow: hidden;
    border-radius: 5px;
    background: #eee9e4;
}

.technical-chart-segment {
    height: 100%;
}

.technical-chart-passed {
    background: #26734d;
}

.technical-chart-failed {
    background: #b84b42;
}

.technical-chart-blocked {
    background: #a46b18;
}

.technical-chart-count {
    text-align: right;
    font-size: 11px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
}

@media (max-width: 560px) {
    .technical-chart-card {
        padding: 15px;
    }

    .technical-chart-row {
        grid-template-columns: 78px minmax(0, 1fr) 38px;
        gap: 7px;
    }

    .technical-chart-date {
        font-size: 10px;
    }
}



        .check-list li {
            padding:
                15px 16px;

            border-radius:
                16px;

            background:
                #ffffff;

            border:
                1px solid
                var(--border);

            box-shadow:
                0 10px 30px
                rgba(
                    65,
                    48,
                    38,
                    0.04
                );

            font-size:
                13px;
        }

        .check {
            display:
                inline-flex;

            align-items:
                center;

            justify-content:
                center;

            width:
                21px;

            height:
                21px;

            margin-right:
                8px;

            border-radius:
                50%;

            background:
                #e8f2ec;

            color:
                var(--success);

            font-weight:
                800;
        }

        .badge {
            display:
                inline-flex;

            align-items:
                center;

            gap:
                7px;

            padding:
                6px 10px;

            border-radius:
                999px;

            background:
                #f6ecd9;

            color:
                #926119;

            font-size:
                12px;

            font-weight:
                650;

            margin-bottom:
                14px;
        }

        .dot {
            width:
                7px;

            height:
                7px;

            border-radius:
                50%;

            background:
                currentColor;
        }

        .comparison-grid .card {
            display:
                flex;

            flex-direction:
                column;
        }

        .comparison-grid .label {
            min-height:
                18px;
        }

        .comparison-grid .metric {
            min-height:
                42px;

            display:
                flex;

            align-items:
                center;

            margin-bottom:
                8px;
        }

        .comparison-grid .details {
            min-height:
                66px;

            margin-top:
                0;
        }

        .keyword-table {
    width: 100%;
    border-collapse: collapse;
}

.keyword-table th,
.keyword-table td {
    padding:
        15px 14px;

    text-align:
        left;

    border-bottom:
        1px solid
        rgba(
            97,
            82,
            73,
            0.10
        );
}

.keyword-table th {
    font-size:
        11px;

    text-transform:
        uppercase;

    letter-spacing:
        0.07em;

    color:
        #8c817b;

    font-weight:
        650;
}

.keyword-table td {
    font-size:
        14px;

    color:
        #514a46;
}

.keyword-table tr:last-child td {
    border-bottom:
        none;
}

.keyword-name {
    font-weight:
        650;

    color:
        var(--text);
}

.keyword-position {
    font-weight:
        750;

    font-size:
        16px;
}

.keyword-status {
    display:
        inline-flex;

    padding:
        5px 9px;

    border-radius:
        999px;

    background:
        #f6ecd9;

    color:
        #926119;

    font-size:
        12px;

    font-weight:
        650;
}

.keyword-status.found {
    background:
        #e8f2ec;

    color:
        var(--success);
}

.table-wrapper {
    overflow-x:
        auto;
}

        .footer {
            margin-top:
                42px;

            padding-top:
                18px;

            border-top:
                1px solid
                rgba(
                    88,
                    73,
                    64,
                    0.12
                );

            font-size:
                11px;

            color:
                #8a817c;

            display:
                flex;

            justify-content:
                space-between;

            gap:
                20px;
        }

        @media (
            max-width: 900px
        ) {
            .summary-grid,
            .comparison-grid {
                grid-template-columns:
                    repeat(
                        2,
                        minmax(0, 1fr)
                    );
            }

            .check-list {
                grid-template-columns:
                    repeat(
                        2,
                        minmax(0, 1fr)
                    );
            }

            .serp-layout {
                grid-template-columns:
                    1fr;
            }
        }

        @media (
            max-width: 560px
        ) {
            .container {
                padding:
                    28px 16px 44px;
            }

            .hero {
                padding:
                    23px 20px;
            }

            .summary-grid,
            .comparison-grid,
            .check-list,
            .data-grid {
                grid-template-columns:
                    1fr;
            }

            .metric {
                font-size:
                    31px;
            }

            .footer {
                flex-direction:
                    column;
            }
        }

        .keyword-history {
    margin-top: 10px;
    font-weight: 400;
    font-size: 13px;
}

.keyword-history summary {
    cursor: pointer;
    font-weight: 600;
}

.keyword-history ol {
    margin: 12px 0 0;
    padding-left: 20px;
}

.keyword-history li {
    margin-bottom: 12px;
}

.keyword-history time {
    color: #766d67;
}    

    </style>
</head>

<body>
<main class="container">

    <section class="hero">

        <div class="eyebrow">
            SEO Monitor
        </div>

        <h1>
            ${report.siteName}
        </h1>

        <p class="subtitle">
            Seguimiento técnico,
            indexabilidad y visibilidad
            orgánica
        </p>
        
        ${
          attemptWarning
            ? `<p class="details status-warning">${attemptWarning}</p>`
            : ""
        }
    </section>

    <section class="grid summary-grid">

        
<div class="card">

    <div class="label">
        Estado del sitio web
    </div>

    <div class="metric ${
      technicalSeo !== null && technicalPassed === technicalTotal
        ? "status-ok"
        : "status-warning"
    }">
        ${
          technicalSeo === null
            ? "N/A"
            : `${technicalPassed} / ${technicalTotal}`
        }
    </div>

    <div class="details">
        ${technicalStatusText}
    </div>

    <div class="technical-audit-date">
        ${
          technicalAuditDate
            ? `Última revisión: ${escapeHtml(technicalAuditDate)}`
            : "Aún no se ha realizado una revisión"
        }
    </div>

</div>
        <div class="card">

    <div class="label">
        Posición media · Search Console
    </div>

    <div class="metric">
        ${
          primarySearchConsoleQuery?.position != null
            ? primarySearchConsoleQuery.position.toFixed(2)
            : "N/A"
        }
    </div>

    <div class="details">
        ${
          primarySearchConsoleQuery
            ? `${primarySearchConsoleQuery.clicks} clics · ${primarySearchConsoleQuery.impressions} impresiones`
            : "Sin datos de la consulta principal"
        }
        <br />
        Últimos 3 meses
    </div>

</div>

        <div class="card">

            <div class="label">
                Posición orgánica · Keyword principal
            </div>

            <div class="metric ${
              report.latest.status === "success"
                ? "status-ok"
                : "status-warning"
            }">
                ${latestPosition}
            </div>

            <div class="details">
                ${latestStatus}
            </div>

        </div>

        <div class="card">

    <div class="label">
        Histórico
    </div>

    <div class="metric">
        ${report.change.measurableMeasurements}
    </div>

    <div class="details">
        Mediciones válidas
        <br />
        ${report.change.totalMeasurements} totales
    </div>

</div>

        ${
          brandRanking
           ? `
      <div class="card brand-ranking-card">
        <div class="label">
          Última posición válida registrada · hotel casa malva
        </div>

        <div class="metric status-ok">
          #${brandRanking.latest.position}
        </div>

        <div class="details">
          Google móvil · México
          <br />
          Medición: ${formatDate(brandRanking.latest.checkedAt)}
          <br />
          Último resultado válido registrado; no es una medición en tiempo real.
        </div>
      </div>
    `
          : ""
      }
    </section>

    <h2 class="section-title">
        Ranking puntual en Google · SerpApi
    </h2>

    <section class="serp-layout">

        <div class="card">

            <div class="badge">
                <span class="dot"></span>

                Google Organic · SerpApi
            </div>

                        <div class="keyword">
                ${escapeHtml(report.keyword)}
            </div>

            <div class="details search-context">
                ${
                  report.searchContext
                    ? `Última medición válida · ${
                        report.searchContext.device === "mobile"
                          ? "Móvil"
                          : "Escritorio"
                      } · País: ${escapeHtml(
                        report.searchContext.country,
                      )} · Idioma: ${escapeHtml(report.searchContext.language)}`
                    : "Sin condiciones de búsqueda registradas"
                }
            </div>

            <div class="data-grid">

                <div class="datum">

                    <div class="datum-name">
                        Estado
                    </div>

                    <div class="datum-value">
                        ${latestStatus}
                    </div>

                </div>

                <div class="datum">

                    <div class="datum-name">
                        Posición
                    </div>

                    <div class="datum-value">
                        ${
                          report.latest.position !== null
                            ? `#${report.latest.position}`
                            : "No encontrada"
                        }
                    </div>

                </div>

                <div class="datum">

                    <div class="datum-name">
                        Cobertura
                    </div>

                    <div class="datum">
    <div class="datum-name">
        Límite de búsqueda
    </div>

    <div class="datum-value">
        ${searchLimitText}
    </div>
</div>

                    <div class="datum-value">
                        ${coverageText}
                    </div>

                </div>

                <div class="datum">

                    <div class="datum-name">
                        Dispositivo
                    </div>

                    <div class="datum-value">
                        Mobile
                    </div>

                </div>

                <div class="datum">

                    <div class="datum-name">
                        Ubicación
                    </div>

                    <div class="datum-value">
                        Guanajuato, Gto., México
                    </div>

                </div>

                <div class="datum">

                    <div class="datum-name">
                        Última medición
                    </div>

                    <div class="datum-value">
                        ${latestDate}
                    </div>

                </div>

            </div>

        </div>

        <div class="card">

            <div class="label">
                Lectura actual
            </div>

            <div class="metric ${
              report.latest.status === "success"
                ? "status-ok"
                : "status-warning"
            }">
                ${
                  report.latest.status === "success"
                    ? `#${report.latest.position}`
                    : report.latest.status === "not_found"
                      ? "Sin ranking"
                      : "Sin mediciones"
                }
            </div>

            <div class="details">
                ${readingText}
            </div>

        </div>

    </section>

    <h2 class="section-title">
    Keywords monitoreadas
</h2>

<div class="card table-wrapper">

    <table class="keyword-table">

        <thead>
            <tr>
                <th>
                    Keyword
                </th>

                <th>
                    Baseline
                </th>

                <th>
                    Actual
                </th>

                <th>
                    Ranking del dominio
                </th>

                <th>
                    Cambio
                </th>

                <th>
                    Estado
                </th>

                <th>
                    Mediciones
                </th>
            </tr>
        </thead>

        <tbody>

            ${keywordSummaries
              .map((summary) => {
                const baseline =
                  summary.baseline.position !== null
                    ? `#${summary.baseline.position}`
                    : summary.baseline.status === "not_found"
                      ? "Sin ranking"
                      : "Sin mediciones";
                const current =
                  summary.latest.position !== null
                    ? `#${summary.latest.position}`
                    : summary.latest.status === "not_found"
                      ? "Sin ranking"
                      : "Sin mediciones";
                const measurementDate = summary.latest.checkedAt
                    ? formatDate(summary.latest.checkedAt)
                    : null;
                const domainRanking =
                    summary.latest.domainMatchedPosition !== null &&
                    summary.latest.domainMatchedPosition !== undefined
                        ? `#${summary.latest.domainMatchedPosition}`
                        : "Dominio no encontrado";

                const change =
                  summary.positionChange === null
                    ? summary.baseline.status === "not_found" &&
                      summary.latest.status === "success"
                      ? "Nuevo ranking"
                      : "—"
                    : summary.positionChange > 0
                      ? `+${summary.positionChange}`
                      : String(summary.positionChange);

                const found = summary.latest.status === "success";

                const status = found
                  ? "Encontrado"
                  : summary.latest.status === "not_found"
                    ? summary.latest.searchLimit != null
                      ? `No encontrado hasta posición ${summary.latest.searchLimit}`
                      : "No encontrado en resultados consultados"
                    : summary.latest.status === "unresolved"
                      ? "Posición no verificable"
                      : "Sin dato";

                const failedAttempt =
                  summary.latestAttempt?.status === "error" ||
                  summary.latestAttempt?.status === "blocked" ||
                  summary.latestAttempt?.status === "unresolved";

                const history = summary.history ?? [];

                const historyHtml =
                  history.length === 0
                    ? ""
                    : `
                            <details class="keyword-history">
                                <summary>
                                    Ver historial (${history.length})
                                </summary>
                                <ol>
                                    ${history
                                      .map((measurement) => {
                                        const statusText =
                                          measurement.status === "success"
                                            ? "Encontrado"
                                            : measurement.status === "not_found"
                                              ? "No encontrado en resultados consultados"
                                              : measurement.status ===
                                                  "unresolved"
                                                ? "Posición no verificable"
                                                : measurement.status ===
                                                    "blocked"
                                                  ? "Medición bloqueada"
                                                  : "Error de medición";

                                        const positionText =
                                          measurement.status === "success" &&
                                          measurement.position !== null
                                            ? ` · #${measurement.position}`
                                            : "";

                                        return `
                                            <li>
                                                <time datetime="${escapeHtml(measurement.checkedAt)}">
                                                    ${escapeHtml(formatDate(measurement.checkedAt))}
                                                </time>
                                                <div>
                                                    ${statusText}${positionText}
                                                </div>
                                            </li>
                                        `;
                                      })
                                      .join("")}
                                </ol>
                            </details>
                        `;

                return `
                                <tr>

                                    <td class="keyword-name">
                                        ${escapeHtml(summary.query)}
                                        ${historyHtml}
                                    </td>

                                    <td>
                                        ${baseline}
                                    </td>

                                    <td class="keyword-position">
                                        ${current}
                                        <div class="details">
                                            ${
                                              measurementDate
                                                ? `Medición: ${escapeHtml(measurementDate)}`
                                                : 'Pendiente de actualización'
                                            }
                                        </div>
                                    </td>

                                    <td class="keyword-domain-position">
                                        ${
                                            summary.latest.domainMatchedUrl
                                                ? `<a href="${escapeHtml(summary.latest.domainMatchedUrl)}"
                                                    target="_blank"
                                                    rel="noopener noreferrer">
                                                    ${domainRanking}
                                                </a>`
                                                : domainRanking
                                        }
                                    </td>

                                    <td>
                                        ${change}
                                    </td>

                                    <td>
                                        <span class="keyword-status ${
                                          found ? "found" : ""
                                        }">
                                            ${status}
                                        </span>
                                        ${
                                          failedAttempt
                                            ? `<div class="details">
        Último intento sin medición válida<br />
        ${formatDate(summary.latestAttempt!.checkedAt)}
<br />
Motivo: ${
                                                summary.latestAttempt
                                                  ?.status === "blocked"
                                                  ? "Medición bloqueada"
                                                  : summary.latestAttempt
                                                        ?.status ===
                                                      "unresolved"
                                                    ? "Posición no verificable"
                                                    : "Error de medición"
                                              }
       </div>`
                                            : ""
                                        }
                                    </td>

                                    <td>
                                        ${summary.measurableMeasurements}
                                        /
                                        ${summary.totalMeasurements}
                                    </td>

                                </tr>
                            `;
              })
              .join("")}

        </tbody>

    </table>

</div>

    <h2 class="section-title">
         Rendimiento orgánico histórico · Google Search Console
    </h2>

    <p>
        Comparación: últimos 3 meses frente a los 3 meses anteriores.
        Las posiciones son promedios del periodo, no rankings en tiempo real.
    </p>

    <div class="card table-wrapper">
        <table class="keyword-table">
            <thead>
                <tr>
                     <th>Consulta</th>
    <th>Clics actuales</th>
    <th>Clics anteriores</th>
    <th>Impresiones actuales</th>
    <th>Impresiones anteriores</th>
    <th>CTR actual</th>
    <th>Posición media</th>
    <th>Posición anterior</th>
                </tr>
            </thead>

            <tbody>
                ${
                  report.searchConsole?.queries.length
                    ? report.searchConsole.queries
                        .map(
                          (query) => `
                            <tr>
                                 <td>${escapeHtml(query.query)}</td>
                                 <td>${query.clicks}</td>
                                    <td>${query.previousClicks}</td>
                                    <td>${query.impressions}</td>
                                    <td>${query.previousImpressions}</td>
                                    <td>${query.ctr.toFixed(2)}%</td>
                                    <td>${query.position?.toFixed(2) ?? "Sin datos"}</td>
                                    <td>${query.previousPosition?.toFixed(2) ?? "Sin datos"}</td>
                                                            </tr>
                          `,
                        )
                        .join("")
                    : `
                        <tr>
                            <td colspan="8">
                                Sin datos de Search Console disponibles
                            </td>
                        </tr>
                      `
                }
            </tbody>
        </table>
    </div>

    <h2 class="section-title">
        Estado técnico
    </h2>

    <ul class="check-list">
        ${
          technicalChecks.length > 0
            ? technicalChecks
                .map((check) => {
                  const status =
                    check.status ?? (check.passed ? "passed" : "failed");

                  const icon =
                    status === "passed"
                      ? "✓"
                      : status === "blocked"
                        ? "⏳"
                        : "!";

                  const description =
                    status === "passed"
                      ? "Correcto"
                      : status === "blocked"
                        ? "Medición bloqueada"
                        : "Falló";

                  return `
    <li>
      <span class="check">
        ${icon}
      </span>

      ${escapeHtml(check.label)}
      — ${description}
    </li>
  `;
                })
                .join("")
            : `
                    <li>
                        Sin auditoría técnica disponible
                    </li>
                `
        }
    </ul>

${
  technicalHistoryChart
    ? `
    <div class="card technical-chart-card">
      <div class="technical-chart-title">
        Evolución de auditorías técnicas
      </div>

      <div class="technical-chart-legend">
        <span class="technical-legend-item">
          <span class="technical-legend-dot technical-chart-passed"></span>
          Aprobadas
        </span>

        <span class="technical-legend-item">
          <span class="technical-legend-dot technical-chart-failed"></span>
          Fallidas
        </span>

        <span class="technical-legend-item">
          <span class="technical-legend-dot technical-chart-blocked"></span>
          Bloqueadas
        </span>
      </div>

      ${technicalHistoryChart}
    </div>
    `
    : ""
}


        ${
          (report.technicalSeoHistory ?? []).length > 0
            ? `
            <div class="card technical-history-card">
                <details class="keyword-history technical-history">
                    <summary>
                        Ver historial técnico (${report.technicalSeoHistory!.length})
                    </summary>

                    <ol>
                        ${report
                          .technicalSeoHistory!.map(
                            (audit) => `
                            <li>
                                <time datetime="${escapeHtml(audit.checkedAt)}">
                                    ${escapeHtml(formatDate(audit.checkedAt))}
                                </time>

                                <div>
                                    ${audit.passed} / ${audit.total} checks correctos
                                </div>

                                <ul>
                                    ${audit.checks
                                      .map(
                                        (check) => `
                                        <li>
                                            ${check.passed ? "✓" : "!"}
                                            ${escapeHtml(check.label)}:
                                            ${
                                              check.status === "blocked"
                                                ? "Medición bloqueada"
                                                : check.passed
                                                  ? "Correcto"
                                                  : "Falló"
                                            }
                                        </li>
                                    `,
                                      )
                                      .join("")}
                                </ul>
                            </li>
                        `,
                          )
                          .join("")}
                    </ol>
                </details>
            </div>
        `
            : ""
        }
    <h2 class="section-title">
        Baseline vs actual
    </h2>

    <section class="grid comparison-grid">

        <div class="card">

            <div class="label">
                Baseline
            </div>

            <div class="metric">
                ${baselinePosition}
            </div>

            <div class="details">
                ${baselineDescription}
                <br />

                ${baselineDate}
            </div>

        </div>

        <div class="card">

            <div class="label">
                Estado actual
            </div>

            <div class="metric">
                ${latestPosition}
            </div>

            <div class="details">
                ${latestStatus}
                <br />

                ${latestDate}
            </div>

        </div>

        <div class="card">

            <div class="label">
                Resultados revisados
            </div>

            <div class="metric">
                ${report.latest.resultsReviewed ?? "N/A"}
            </div>

            <div class="details">
                ${pagesText}
            </div>

        </div>

        <div class="card">

            <div class="label">
                Mercado
            </div>

            <div class="metric">
                MX
            </div>

            <div class="details">
                Español · Mobile
            </div>

        </div>

    </section>

    <footer class="footer">

        <div>
            SEO Monitor · ${report.siteId}
        </div>

        <div>
            Actualización:
            ${latestDate}
        </div>

    </footer>

</main>
</body>
</html>
`;
}
