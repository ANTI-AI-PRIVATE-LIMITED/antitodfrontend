import './honeypot.css';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
  type KeyboardEvent,
} from 'react';
import CopyValue from '../components/common/CopyValue';
import PlanExportButton from '../components/common/PlanExportButton';
import { escapeCsv } from '../utils/exportHelpers';
import { isPublicDemo } from '../utils/demoMode';

import {
  Activity,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CircleX,
  Clock3,
  Command,
  Download,
  Globe2,
  RefreshCw,
  Search,
  ShieldAlert,
  TerminalSquare,
  X,
} from 'lucide-react';

import type { LogEventV2 } from '../../api/services';
import { dataProvider } from '../services/dataProvider';
import { exportAsJson } from '../utils/exportHelpers';
import { calibrateEventThreatScore } from '../utils/eventScoring';
import PageHeader from '../components/layout/PageHeader';

interface HoneypotLogsProps {
  onNavigate: (id: string) => void;
}

type Severity = 'critical' | 'high' | 'medium' | 'low';

const SEVERITY_CONFIG: Record<
  Severity,
  {
    label: string;
    short: string;
  }
> = {
  critical: {
    label: 'Critical',
    short: 'CRIT',
  },
  high: {
    label: 'High',
    short: 'HIGH',
  },
  medium: {
    label: 'Medium',
    short: 'MED',
  },
  low: {
    label: 'Low',
    short: 'LOW',
  },
};

function getSeverity(
  threatScore: number | null | undefined,
): Severity {
  const score = threatScore ?? 0;

  if (score >= 80) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 20) return 'medium';
  return 'low';
}

function getEventSeverity(event: Pick<LogEventV2, 'risk_level' | 'threat' | 'severity' | 'threat_score'>): Severity {
  const raw = String(event.risk_level ?? event.threat?.risk_level ?? event.severity ?? '')
    .trim()
    .toLowerCase();
  if (raw === 'critical' || raw === 'high' || raw === 'medium' || raw === 'low') {
    return raw;
  }
  return getSeverity(event.threat_score);
}

function formatTimestamp(
  timestamp: string | undefined,
): string {
  if (!timestamp) return 'Unknown';

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return 'Unknown';
  }

  return date.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function formatTime(
  timestamp: string | undefined,
): string {
  if (!timestamp) return '—';

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function prettyEventType(
  value: string | undefined,
): string {
  if (!value) return 'Unknown event';

  return value
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (letter) =>
      letter.toUpperCase(),
    );
}

function escapeCsvValue(
  value: unknown,
): string {
  return escapeCsv(value);
}

function downloadFile(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], {
    type: mimeType,
  });

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';

  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  URL.revokeObjectURL(url);
}

function exportEventsToJson(events: LogEventV2[]): void {
  exportAsJson(
    'antitode-honeypot-events',
    'Honeypot Logs',
    events,
  );
}

function exportEventsToCsv(
  events: LogEventV2[],
): void {
  const headers = [
    'Event ID',
    'Timestamp',
    'Source IP',
    'Destination Port',
    'Event Type',
    'Honeypot',
    'Country',
    'Country Code',
    'ASN',
    'Username',
    'Threat Score',
    'Severity',
    'Command',
  ];

  const rows = events.map((event) => {
    const severity = getEventSeverity(event);

    return [
      event.event_id,
      event.timestamp,
      event.src_ip,
      event.dst_port,
      event.event_type,
      event.honeypot,
      event.country,
      event.geo_country,
      event.asn,
      event.username,
      event.threat_score,
      severity,
      event.command,
    ];
  });

  const csv = [
    headers.map(escapeCsvValue).join(','),
    ...rows.map((row) =>
      row.map(escapeCsvValue).join(','),
    ),
  ].join('\n');

  downloadFile(
    `antitode-honeypot-events-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`,
    csv,
    'text/csv;charset=utf-8;',
  );
}

// The API nests the score under `threat` and keeps username, password and command inside the
// honeypot_data JSON string. The table and detail panel read flat fields, so fill them in here.
function normalizeEvent(e: LogEventV2): LogEventV2 {
  let inner: any = null;
  if (typeof e.honeypot_data === 'string' && e.honeypot_data) {
    try {
      const parsed = JSON.parse(e.honeypot_data);
      inner = parsed?.[e.honeypot] ?? (parsed ? Object.values(parsed)[0] : null);
    } catch {
      inner = null;
    }
  }
  const username = e.username ?? inner?.username;
  const password = e.password ?? inner?.password;
  const command = e.command ?? inner?.input ?? inner?.command;
  const calibratedScore = calibrateEventThreatScore(
    e.event_type,
    e.threat_score ?? e.threat?.threat_score,
    { username, password, command }
  );

  return {
    ...e,
    threat_score: calibratedScore,
    risk_level: e.risk_level ?? e.threat?.risk_level ?? e.severity,
    username,
    password,
    command,
  };
}

export default function HoneypotLogsPage({
  onNavigate,
}: HoneypotLogsProps) {
  const [events, setEvents] = useState<LogEventV2[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState<boolean>(false);
  const [total, setTotal] = useState<number>(0);
  const [offset, setOffset] = useState<number>(0);
  const limit = 50;

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sevFilter, setSevFilter] =
    useState<'ALL' | Severity>('ALL');
  const [honeypotFilter, setHoneypotFilter] =
    useState('ALL');

  const [loadFailed, setLoadFailed] = useState(false);
  const latestFetchRef = useRef(0);

  useEffect(() => {
    const handler = setTimeout(() => {
      const next = search.trim();
      setDebouncedSearch((prev) => {
        if (prev !== next) setOffset(0);
        return next;
      });
    }, 300);
    return () => clearTimeout(handler);
  }, [search]);

  const fetchLogs = useCallback(
    async (
      currentOffset = offset,
      currentSearch = debouncedSearch,
      currentHoneypot = honeypotFilter,
      currentSeverity = sevFilter,
    ) => {
      const requestId = ++latestFetchRef.current;
      setLoadFailed(false);
      setIsLoadingEvents(true);
      try {
        const resp = await dataProvider.getLogEventsPaged({
          limit,
          offset: currentOffset,
          search: currentSearch || undefined,
          honeypot: currentHoneypot !== 'ALL' ? currentHoneypot : undefined,
          risk_level: currentSeverity !== 'ALL' ? currentSeverity : undefined,
        });
        if (requestId !== latestFetchRef.current) return;
        setEvents((resp?.events || []).map(normalizeEvent));
        setTotal(resp?.total ?? resp?.events?.length ?? 0);
      } catch (err) {
        if (requestId !== latestFetchRef.current) return;
        console.error('Failed to load honeypot logs:', err);
        setLoadFailed(true);
        setEvents([]);
        setTotal(0);
      } finally {
        if (requestId === latestFetchRef.current) {
          setIsLoadingEvents(false);
        }
      }
    },
    [offset, limit, debouncedSearch, honeypotFilter, sevFilter],
  );

  useEffect(() => {
    void fetchLogs(offset, debouncedSearch, honeypotFilter, sevFilter);
  }, [offset, debouncedSearch, honeypotFilter, sevFilter, fetchLogs]);

  const refresh = async () => {
    await fetchLogs(offset, debouncedSearch, honeypotFilter, sevFilter);
  };

  const setPage = (newPageOffset: number) => {
    setOffset(newPageOffset);
  };

  const [selectedEventId, setSelectedEventId] =
    useState<string | null>(null);

  const [isRefreshing, setIsRefreshing] =
    useState(false);

  const tableWrap = useRef<HTMLDivElement>(null);
  const inspector = useRef<HTMLDialogElement>(null);

  const selectedEvent = useMemo(
    () =>
      events.find(
        (event) =>
          event.event_id ===
          selectedEventId,
      ) ?? null,
    [events, selectedEventId],
  );

  useEffect(() => {
    const dialog = inspector.current;
    if (selectedEvent && dialog) {
      dialog.showModal();
      return () => dialog.close();
    }
    if (selectedEventId !== null) setSelectedEventId(null);
  }, [selectedEvent, selectedEventId]);

  const filterSource = (ip: string) => {
    setSelectedEventId(null);
    setSearch(ip);
    setOffset(0);
  };

  const uniqueHoneypots = useMemo(() => {
    const fromEvents = events.map((event) => event.honeypot).filter(Boolean);
    const standard = ['cowrie', 'dionaea', 'heralding', 'glastopf'];
    return Array.from(new Set([...standard, ...fromEvents])).sort((a, b) =>
      a.localeCompare(b),
    );
  }, [events]);

  const filtered = useMemo(() => {
    const normalized =
      search.trim().toLowerCase();

    return events.filter((event) => {
      const searchable = [
        event.src_ip,
        event.event_type,
        event.command,
        event.honeypot,
        event.username,
        event.country,
        event.geo_country,
        event.asn,
        String(event.dst_port ?? ''),
      ];

      const matchesSearch =
        !normalized ||
        searchable.some((value) =>
          value
            ?.toLowerCase()
            .includes(normalized),
        );

      const severity = getEventSeverity(event);

      const matchesSeverity =
        sevFilter === 'ALL' ||
        severity === sevFilter;

      const matchesHoneypot =
        honeypotFilter === 'ALL' ||
        event.honeypot === honeypotFilter;

      return (
        matchesSearch &&
        matchesSeverity &&
        matchesHoneypot
      );
    });
  }, [
    events,
    search,
    sevFilter,
    honeypotFilter,
  ]);

  const stats = useMemo(() => {
    const critical = filtered.filter(
      (event) =>
        getEventSeverity(event) === 'critical',
    ).length;

    const high = filtered.filter(
      (event) =>
        getEventSeverity(event) === 'high',
    ).length;

    const medium = filtered.filter(
      (event) =>
        getEventSeverity(event) === 'medium',
    ).length;

    const low = filtered.filter(
      (event) =>
        getEventSeverity(event) === 'low',
    ).length;

    const uniqueSources =
      new Set(
        filtered
          .map((event) => event.src_ip)
          .filter(Boolean),
      ).size;

    const uniqueCountries =
      new Set(
        filtered
          .map(
            (event) =>
              event.country ||
              event.geo_country,
          )
          .filter(Boolean),
      ).size;

    const uniqueTypes =
      new Set(
        filtered
          .map(
            (event) =>
              event.event_type,
          )
          .filter(Boolean),
      ).size;

    return {
      total: filtered.length,
      critical,
      high,
      medium,
      low,
      uniqueSources,
      uniqueCountries,
      uniqueTypes,
    };
  }, [filtered]);

  const currentPage =
    Math.floor(offset / limit) + 1;

  const totalPages = Math.max(
    1,
    Math.ceil(total / limit),
  );

  const hasFilters =
    Boolean(search.trim()) ||
    sevFilter !== 'ALL' ||
    honeypotFilter !== 'ALL';

  const clearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setSevFilter('ALL');
    setHoneypotFilter('ALL');
    setOffset(0);
  };

  const handleRefresh = async () => {
    if (isRefreshing) return;

    setIsRefreshing(true);

    try {
      await refresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleEventRowKeyDown = (
    keyboardEvent: KeyboardEvent<HTMLTableRowElement>,
    eventId: string,
  ) => {
    if (keyboardEvent.target !== keyboardEvent.currentTarget) return;
    if (
      keyboardEvent.key === 'Enter' ||
      keyboardEvent.key === ' '
    ) {
      keyboardEvent.preventDefault();
      setSelectedEventId(eventId);
    }
  };

  const goToPage = (page: number) => {
    const nextPage = Math.min(
      totalPages,
      Math.max(1, page),
    );

    tableWrap.current?.scrollTo({ top: 0 });
    tableWrap.current?.scrollIntoView({ block: 'start' });
    setPage(
      (nextPage - 1) * limit,
    );
  };

  const selectedSeverity = selectedEvent
    ? getEventSeverity(selectedEvent)
    : null;



  return (
    <div className="at-honeypot-page-v2">
      <PageHeader
        breadcrumbs={[
          { label: 'Operations' },
          { label: 'Honeypot Logs' },
        ]}
        title="Honeypot Logs"
        actions={
          <>
            <button
              type="button"
              className="at-btn at-btn-primary at-btn-sm"
              onClick={handleRefresh}
              disabled={
                isRefreshing ||
                isLoadingEvents
              }
            >
              <RefreshCw
                size={13}
                className={
                  isRefreshing
                    ? 'at-spin'
                    : ''
                }
              />

              {isRefreshing
                ? 'Refreshing'
                : 'Refresh'}
            </button>

            <button
              type="button"
              className="at-btn at-btn-secondary at-btn-sm"
              disabled={
                filtered.length === 0
              }
              onClick={() =>
                exportEventsToCsv(filtered)
              }
              title={filtered.length === 0 ? 'No events to export' : undefined}
            >
              <Download size={13} />
              Export CSV
            </button>
            <PlanExportButton
              kind="json"
              className="at-btn at-btn-secondary at-btn-sm"
              onExport={() => exportEventsToJson(filtered)}
              emptyMessage={filtered.length === 0 ? 'No events to export' : undefined}
            >
              Export JSON
            </PlanExportButton>
          </>
        }
        filters={
          <div className="at-hp-toolbar">
            <div className="at-hp-search">
              <Search size={14} />

              <input
                type="search"
                value={search}
                onChange={(event) =>
                  setSearch(
                    event.target.value,
                  )
                }
                placeholder="Search IP, command or event type"
                aria-label="Search honeypot events"
                spellCheck={false}
              />

              {search && (
                <button
                  type="button"
                  onClick={() =>
                    setSearch('')
                  }
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <label className="at-hp-filter">
              <span>Severity</span>

              <select
                aria-label="Severity"
                value={sevFilter}
                onChange={(event) => {
                  setSevFilter(
                    event.target
                      .value as
                    | 'ALL'
                    | Severity,
                  );
                  setOffset(0);
                }}
              >
                <option value="ALL">
                  All severities
                </option>
                <option value="critical">
                  Critical
                </option>
                <option value="high">
                  High
                </option>
                <option value="medium">
                  Medium
                </option>
                <option value="low">
                  Low
                </option>
              </select>
            </label>

            <label className="at-hp-filter">
              <span>Honeypot</span>

              <select
                aria-label="Honeypot"
                value={honeypotFilter}
                onChange={(event) => {
                  setHoneypotFilter(
                    event.target.value,
                  );
                  setOffset(0);
                }}
              >
                <option value="ALL">
                  All honeypots
                </option>

                {uniqueHoneypots.map(
                  (honeypot) => (
                    <option
                      key={honeypot}
                      value={honeypot}
                    >
                      {honeypot}
                    </option>
                  ),
                )}
              </select>
            </label>

            {hasFilters && (
              <button
                type="button"
                className="at-hp-clear"
                onClick={clearFilters}
              >
                <CircleX size={13} />
                Clear
              </button>
            )}
          </div>
        }
      />

      <div className="at-honeypot-page-scroll custom-scrollbar">
        <div className="at-honeypot-page-content">

          {/* ===============================================================
              Analytics strip
             =============================================================== */}

          <section className="at-hp-summary" aria-label="Metrics for this page">
            {[
              { label: 'Visible events', count: stats.total, Icon: Activity },
              { label: 'Critical', count: stats.critical, Icon: ShieldAlert },
              { label: 'Source IPs', count: stats.uniqueSources, Icon: Globe2 },
              { label: 'Countries', count: stats.uniqueCountries, Icon: Globe2 },
              { label: 'Event types', count: stats.uniqueTypes, Icon: Command },
            ].map(({ label, count, Icon }) => (
              <div className={`at-hp-summary-card${label === 'Critical' ? ' danger' : ''}`} key={label}>
                <div><span>{label}</span><Icon size={15} /></div>
                <strong>{loadFailed || (isLoadingEvents && !events.length) ? '—' : count.toLocaleString()}</strong>
              </div>
            ))}
          </section>

          {/* ===============================================================
              Workspace
             =============================================================== */}

          <section className="at-hp-workspace no-inspector">

            {/* Event stream */}

            <div className="at-hp-stream-panel">
              <div className="at-hp-stream-header">
                <div className="hp-log-title">
                  <h2>Event log</h2>
                  {stats.total > 0 && (
                    <span className="hp-mix" role="img"
                      aria-label={`This page: ${stats.critical} critical, ${stats.high} high, ${stats.medium} medium, ${stats.low} low`}
                      title={`This page: ${stats.critical} critical, ${stats.high} high, ${stats.medium} medium, ${stats.low} low`}>
                      {(['critical', 'high', 'medium', 'low'] as const).map(level =>
                        stats[level] > 0 && <i key={level} className={level} style={{ flexGrow: stats[level] }} />
                      )}
                    </span>
                  )}
                </div>
                <span className="at-hp-record-count" role="status">
                  {isLoadingEvents ? 'Updating…' : loadFailed ? 'Unavailable' :
                    `${total.toLocaleString()} ${isPublicDemo() ? 'demo ' : ''}${total === 1 ? 'event' : 'events'}`}
                </span>
              </div>

              <div className="log-severity" role="group" aria-label="Quick severity filters">
                {(['ALL', 'critical', 'high', 'medium', 'low'] as const).map(level => (
                  <button type="button" key={level} aria-pressed={sevFilter === level}
                    onClick={() => { setSevFilter(level); setOffset(0); }}>
                    <i className={level} />{level === 'ALL' ? 'All events' : level}
                  </button>
                ))}
              </div>
              <div ref={tableWrap} className="at-hp-table-wrap">
                <table className="at-hp-table" aria-label="Honeypot events">
                  <thead>
                    <tr>
                      <th scope="col">Time</th>
                      <th scope="col">Source</th>
                      <th scope="col">Event</th>
                      <th scope="col">Honeypot</th>
                      <th scope="col">Origin</th>
                      <th scope="col">Score</th>
                      <th scope="col">Severity</th>
                      <th />
                    </tr>
                  </thead>

                  <tbody>
                    {isLoadingEvents &&
                      events.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="at-hp-empty"
                        >
                          <RefreshCw
                            size={20}
                            className="at-spin"
                          />

                          <strong>
                            Loading telemetry
                          </strong>

                          <span>
                            Fetching the latest
                            honeypot event stream.
                          </span>
                        </td>
                      </tr>
                    ) : loadFailed ? (
                      <tr><td colSpan={8} className="at-hp-empty">
                        <strong role="alert">Couldn’t load events</strong>
                        <button type="button" onClick={handleRefresh}>Try again</button>
                      </td></tr>
                    ) : filtered.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="at-hp-empty"
                        >
                          <ShieldAlert size={20} />

                          <strong>
                            {hasFilters
                              ? 'No events match the current filters'
                              : 'No events yet'}
                          </strong>

                          <span>
                            {hasFilters
                              ? 'Try changing the search or severity filters.'
                              : 'Check your honeypot connection or refresh to look for new events.'}
                          </span>

                          {hasFilters && (
                            <button
                              type="button"
                              onClick={clearFilters}
                            >
                              Clear all filters
                            </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      filtered.map((event) => {
                        const severity =
                          getEventSeverity(event);

                        const active =
                          selectedEventId ===
                          event.event_id;

                        return (
                          <tr
                            key={event.event_id}
                            className={
                              active
                                ? 'active'
                                : ''
                            }
                            aria-haspopup="dialog"
                            tabIndex={0}
                            aria-selected={active}
                            onClick={() =>
                              setSelectedEventId(
                                event.event_id,
                              )
                            }
                            onKeyDown={(
                              keyboardEvent,
                            ) =>
                              handleEventRowKeyDown(
                                keyboardEvent,
                                event.event_id,
                              )
                            }
                          >
                            <td>
                              <div className="at-hp-time-cell">
                                <strong>
                                  {formatTime(
                                    event.timestamp,
                                  )}
                                </strong>

                                <span>
                                  {new Date(
                                    event.timestamp,
                                  ).toLocaleDateString(
                                    'en-US',
                                    {
                                      month: 'short',
                                      day: 'numeric',
                                    },
                                  )}
                                </span>
                              </div>
                            </td>

                            <td>
                              <div className="at-hp-source-cell">
                                <div className="event-source-actions">
                                <button
                                  type="button"
                                  title="Filter by source IP"
                                className="at-hp-source"
                                  onClick={(clickEvent) => {
                                    clickEvent.stopPropagation();

                                    filterSource(event.src_ip);
                                  }}
                                >
                                  {event.src_ip}
                                </button>

                                <CopyValue value={event.src_ip} />
                                </div>
                                {event.src_port && (
                                  <span className="at-hp-subvalue">
                                    Source port {event.src_port}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td>
                              <div className="at-hp-event-cell">
                                <strong>
                                  {prettyEventType(
                                    event.event_type,
                                  )}
                                </strong>

                                <span>
                                  {event.dst_port
                                    ? `Destination ${event.dst_port}`
                                    : event.protocol ||
                                    'Telemetry event'}
                                </span>
                              </div>
                            </td>

                            <td>
                              <span className="at-hp-honeypot-pill">
                                {event.honeypot ||
                                  'Unknown'}
                              </span>
                            </td>

                            <td>
                              <div className="at-hp-origin-cell">
                                <strong>
                                  {event.country ||
                                    event.geo_country ||
                                    'Unknown'}
                                </strong>

                                {(event.asn || event.asn_org) && (
                                  <span>
                                    {event.asn || event.asn_org}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td>
                              <div className="at-hp-score">
                                <strong>
                                  {event.threat_score ??
                                    '—'}
                                </strong>

                                {event.threat_score !==
                                  undefined && (
                                    <span>
                                      <i
                                        className={
                                          severity
                                        }
                                        style={{
                                          width: `${Math.min(
                                            100,
                                            Math.max(
                                              0,
                                              event.threat_score,
                                            ),
                                          )}%`,
                                        }}
                                      />
                                    </span>
                                  )}
                              </div>
                            </td>

                            <td>
                              <span
                                className={`at-hp-severity ${severity}`}
                              >
                                <i />
                                {
                                  SEVERITY_CONFIG[
                                    severity
                                  ].label
                                }
                              </span>
                            </td>

                            <td>
                              <ChevronRight
                                size={14}
                                className="at-hp-row-arrow"
                              />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <footer className="at-hp-table-footer">
                <div>
                  Showing{' '}
                  <strong>
                    {filtered.length}
                  </strong>{' '}
                  of{' '}
                  <strong>
                    {total}
                  </strong>{' '}
                  events
                </div>

                <div className="at-hp-pagination">
                  <button
                    type="button"
                    onClick={() =>
                      goToPage(
                        currentPage - 1,
                      )
                    }
                    disabled={
                      currentPage <= 1
                    }
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={13} />
                  </button>

                  <span>
                    Page{' '}
                    <strong>
                      {currentPage}
                    </strong>{' '}
                    of{' '}
                    <strong>
                      {totalPages}
                    </strong>
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      goToPage(
                        currentPage + 1,
                      )
                    }
                    disabled={
                      currentPage >=
                      totalPages
                    }
                    aria-label="Next page"
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>
              </footer>
            </div>

            {/* Inspector */}

            {selectedEvent && (
              <dialog ref={inspector} className="at-hp-inspector" aria-labelledby="hp-detail-title"
                onCancel={() => setSelectedEventId(null)}
                onClick={(event) => {
                  if (event.target === event.currentTarget && event.clientX < event.currentTarget.getBoundingClientRect().left) setSelectedEventId(null);
                }}>
                  <div className="at-hp-inspector-header">
                    <div>
                      <span className="at-eyebrow">
                        EVENT DETAIL
                      </span>

                      <h2 id="hp-detail-title">
                        {prettyEventType(
                          selectedEvent.event_type,
                        )}
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setSelectedEventId(null)
                      }
                      aria-label="Close event detail"
                    >
                      <X size={15} />
                    </button>
                  </div>

                  <div className="at-hp-inspector-body">

                    <section className="at-hp-identity">
                      <div className="at-hp-identity-top">
                        <span
                          className={`at-hp-severity large ${selectedSeverity
                            }`}
                        >
                          <i />
                          {
                            SEVERITY_CONFIG[
                              selectedSeverity!
                            ].label
                          }
                        </span>

                        <span className="at-hp-event-time">
                          <Clock3 size={11} />
                          {formatTimestamp(
                            selectedEvent.timestamp,
                          )}
                        </span>
                      </div>

                      <span className="at-hp-label">
                        SOURCE IP
                      </span>

                      <button
                        type="button"
                        className="at-hp-source-ip"
                        onClick={() =>
                          filterSource(selectedEvent.src_ip)
                        }
                      >
                        {selectedEvent.src_ip}
                      </button>

                      <div className="at-hp-score-large">
                        <span>
                          Threat score
                        </span>

                        <strong>
                          {selectedEvent.threat_score ??
                            '—'}
                        </strong>
                      </div>
                    </section>

                    <section className="at-hp-detail-section">
                      <div className="at-hp-section-heading">
                        <span>
                          CONNECTION
                        </span>
                        <Command size={12} />
                      </div>

                      <div className="at-hp-detail-grid">
                        <div>
                          <span>
                            Honeypot
                          </span>
                          <strong>
                            {selectedEvent.honeypot ||
                              '—'}
                          </strong>
                        </div>

                        <div>
                          <span>
                            Destination port
                          </span>
                          <code>
                            {selectedEvent.dst_port ??
                              '—'}
                          </code>
                        </div>

                        <div>
                          <span>
                            Protocol
                          </span>
                          <strong>
                            {selectedEvent.protocol ||
                              selectedEvent.transport ||
                              '—'}
                          </strong>
                        </div>

                        <div>
                          <span>
                            Country
                          </span>
                          <strong>
                            {selectedEvent.country ||
                              selectedEvent.geo_country ||
                              '—'}
                          </strong>
                        </div>

                        <div>
                          <span>
                            ASN
                          </span>
                          <code>
                            {selectedEvent.asn ||
                              selectedEvent.asn_org ||
                              '—'}
                          </code>
                        </div>

                        <div>
                          <span>
                            Username
                          </span>
                          <code>
                            {selectedEvent.username ||
                              '—'}
                          </code>
                        </div>

                        {selectedEvent.password && (
                          <div>
                            <span>
                              Password
                            </span>
                            <code>
                              {selectedEvent.password}
                            </code>
                          </div>
                        )}
                      </div>
                    </section>

                    {selectedEvent.command && (
                      <section className="at-hp-detail-section">
                        <div className="at-hp-section-heading">
                          <span>
                            COMMAND CAPTURED
                          </span>
                          <TerminalSquare size={12} />
                        </div>

                        <div className="at-hp-command">
                          <div>
                            <span>
                              shell
                            </span>
                            <span>
                              captured
                            </span>
                          </div>

                          <code>
                            {selectedEvent.command}
                          </code>
                        </div>
                      </section>
                    )}

                    <section className="at-hp-detail-section">
                      <div className="at-hp-section-heading">
                        <span>
                          EVENT CONTEXT
                        </span>
                        <Activity size={12} />
                      </div>

                      <div className="at-hp-context">
                        <div>
                          <span>
                            Event ID
                          </span>
                          <code>
                            {selectedEvent.event_id}
                          </code>
                        </div>

                        <div>
                          <span>
                            Event type
                          </span>
                          <strong>
                            {selectedEvent.event_type}
                          </strong>
                        </div>

                        <div>
                          <span>
                            Observed
                          </span>
                          <code>
                            {formatTimestamp(
                              selectedEvent.timestamp,
                            )}
                          </code>
                        </div>
                      </div>
                    </section>

                    <section className="at-hp-actions">
                      <button
                        type="button"
                        className="at-btn at-btn-primary"
                        onClick={() =>
                          onNavigate(
                            'net_tools',
                          )
                        }
                      >
                        <ShieldAlert
                          size={14}
                        />
                        Network Recon
                        <ArrowUpRight
                          size={13}
                        />
                      </button>
                    </section>

                    <button
                      type="button"
                      className="at-hp-pivot"
                      onClick={() =>
                        filterSource(selectedEvent.src_ip)
                      }
                    >
                      <Globe2 size={13} />

                      Search this source across
                      telemetry

                      <ChevronRight size={13} />
                    </button>
                  </div>
              </dialog>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}