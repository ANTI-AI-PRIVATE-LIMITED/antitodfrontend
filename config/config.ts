/** Set via `.env` — see `.env.example`. No production default (required for API calls). */
export const BACKEND_URL = (import.meta as any).env?.VITE_BACKEND_URL ?? '';

export const API_ENDPOINTS = {
    // Third-party provider proxies (server-side key injection; keys are not bundled in browser)
    PROXY_CAPABILITIES: '/AdminRoutes/proxy/capabilities',
    PROXY_IPDATA: '/AdminRoutes/proxy/ipdata',
    PROXY_RANSOMWARE_LIVE: '/AdminRoutes/proxy/ransomware-live',
    PROXY_GEMINI: '/AdminRoutes/proxy/gemini',
    PROXY_FETCH: '/AdminRoutes/proxy/fetch',
    PROXY_WEBCHECK: '/AdminRoutes/proxy/webcheck',
    PROXY_PING: '/AdminRoutes/proxy/ping',
    PROXY_PORTSCAN: '/AdminRoutes/proxy/portscan',

    // Admin endpoints
    ADMIN_LOGIN: '/AdminRoutes/adminLogin',
    ADMIN_VERIFY_OTP: '/AdminRoutes/adminVerifyOtp',
    ADMIN_LOGOUT: '/AdminRoutes/logout',
    VERIFY_ADMIN_TOKEN: '/AdminRoutes/verifyAdminAuthToken',
    ADMIN_ME: '/AdminRoutes/me',
    ADMIN_CHANGE_PASSWORD: '/AdminRoutes/me/password',

    // Session management (#32): active devices for the signed-in admin's own account
    SESSIONS_LIST: '/AdminRoutes/me/sessions',
    SESSION_REVOKE: '/AdminRoutes/me/sessions/:sessionId',
    SESSIONS_REVOKE_OTHERS: '/AdminRoutes/me/sessions/revoke-others',
    REGISTER_SERVER: '/AdminRoutes/registerServer',
    REGISTER_SHIPPER: '/AdminRoutes/registerShipper',
    LIST_SERVERS: '/AdminRoutes/listServers',
    LIST_SHIPPERS: '/AdminRoutes/listShippers',
    DEACTIVATE_SHIPPER: '/AdminRoutes/deactivateShipper',
    REACTIVATE_SHIPPER: '/AdminRoutes/reactivateShipper',
    DELETE_SERVER: '/AdminRoutes/servers/:serverId',
    DELETE_SHIPPER: '/AdminRoutes/shippers/:shipperId',
    ADMIN_FORGOT_PASSWORD: '/AdminRoutes/forgotPassword',
    ADMIN_RESET_PASSWORD: '/AdminRoutes/resetPassword',
    ADMIN_VERIFY_EMAIL: '/AdminRoutes/verifyEmail',
    ADMIN_RESEND_VERIFICATION: '/AdminRoutes/resendVerification',
    ADMIN_SIGNUP: '/AdminRoutes/signup',

    // RBAC
    RBAC_PERMISSIONS: '/AdminRoutes/rbac/permissions',
    RBAC_GROUPS: '/AdminRoutes/rbac/groups',
    RBAC_GROUP: '/AdminRoutes/rbac/groups/:groupId',
    RBAC_USERS: '/AdminRoutes/rbac/users',
    RBAC_USER: '/AdminRoutes/rbac/users/:adminId',
    RBAC_AUDIT: '/AdminRoutes/rbac/audit',

    // Billing & Plan
    BILLING_USAGE_ALERTS: '/AdminRoutes/billing/usage-alerts',
    BILLING_USAGE: '/AdminRoutes/billing/usage',
    BILLING_PLANS: '/AdminRoutes/billing/plans',
    BILLING_HISTORY: '/AdminRoutes/billing/history',
    BILLING_SUBSCRIPTION: '/AdminRoutes/billing/subscription',
    BILLING_TRIAL_REMINDERS: '/AdminRoutes/billing/trial-reminders',
    BILLING_SUBSCRIBE: '/AdminRoutes/billing/subscribe',
    BILLING_CHANGE_PLAN: '/AdminRoutes/billing/change-plan',
    BILLING_CANCEL: '/AdminRoutes/billing/cancel',
    BILLING_INVOICES: '/AdminRoutes/billing/invoices',
    BILLING_INVOICES_RECONCILE: '/AdminRoutes/billing/invoices/reconcile',
    BILLING_INVOICE_DETAIL: '/AdminRoutes/billing/invoices/:invoiceId',
    BILLING_INVOICE_RECEIPT: '/AdminRoutes/billing/invoices/:invoiceId/receipt',
    BILLING_INVOICE_ADJUSTMENTS: '/AdminRoutes/billing/invoices/:invoiceId/adjustments',

    // SuperAdmin customer management
    SUPER_ADMIN_LOGIN: '/SuperAdminRoutes/SuperAdminLogin',
    SUPER_ADMIN_VERIFY_OTP: '/SuperAdminRoutes/SuperAdminVerifyOtp',
    SUPER_ADMIN_CUSTOMERS: '/SuperAdminRoutes/customers',
    SUPER_ADMIN_CUSTOMER: '/SuperAdminRoutes/customers/:customerId',
    SUPER_ADMIN_CUSTOMER_TRIAL_REMINDERS: '/SuperAdminRoutes/customers/:customerId/trial-reminders',

    // Marketing / launch campaigns (SuperAdmin)
    MARKETING_CAMPAIGNS: '/MarketingRoutes/campaigns',
    MARKETING_CAMPAIGN: '/MarketingRoutes/campaigns/:campaignId',
    MARKETING_CAMPAIGN_STATUS: '/MarketingRoutes/campaigns/:campaignId/status',

    // Marketing / launch campaigns (public tracking beacon — no auth, mounted at root)
    TRACK_CAMPAIGN_EVENT: '/track/campaign-event',

    // Support Tickets (#35 Customer + #48 Staff Queue)
    TICKETS: '/AdminRoutes/tickets',
    TICKET_DETAIL: '/AdminRoutes/tickets/:id',
    TICKET_REPLY: '/AdminRoutes/tickets/:id/reply',
    TICKET_REOPEN: '/AdminRoutes/tickets/:id/reopen',
    TICKET_ATTACHMENT: '/AdminRoutes/tickets/:id/attachments/:attachmentId',
    STAFF_TICKETS: '/AdminRoutes/staff/tickets',
    STAFF_TICKET_DETAIL: '/AdminRoutes/staff/tickets/:id',
    STAFF_TICKET_CLAIM: '/AdminRoutes/staff/tickets/:id/claim',
    STAFF_TICKET_NOTE: '/AdminRoutes/staff/tickets/:id/note',
    STAFF_TICKET_REPLY: '/AdminRoutes/staff/tickets/:id/reply',
    STAFF_TICKET_RESOLVE: '/AdminRoutes/staff/tickets/:id/resolve',
    STAFF_TICKET_ATTACHMENT: '/AdminRoutes/staff/tickets/:id/attachments/:attachmentId',

    // V1 HoneyPot endpoints (legacy)
    INGEST_LOGS_V1: '/HoneyPotRoutes/ingestHoneyPotLogs',
    GET_LOGS_V1: '/HoneyPotRoutes/getHoneyPotLogs',
    GET_LATEST_LOGS_V1: '/HoneyPotRoutes/getLatestHoneyPotLogs',
    GET_LOG_STATS_V1: '/HoneyPotRoutes/getHoneyPotLogStats',
    GET_HONEYPOT_TYPES: '/HoneyPotRoutes/getHoneyPotTypes',
    GET_HONEYPOT_SERVERS: '/HoneyPotRoutes/getHoneyPotServers',

    // V2 HoneyPot endpoints (recommended)
    INGEST_LOGS_V2: '/HoneyPotRoutes/v2/ingestHoneyPotLogs',
    GET_LOG_EVENTS_V2: '/HoneyPotRoutes/v2/getLogEvents',
    GET_ENTITY_THREAT_INTEL_V2: '/HoneyPotRoutes/v2/getEntityThreatIntel',
    GET_LOG_STATS_V2: '/HoneyPotRoutes/v2/getLogsEventStats',
    GET_PROXY_LOGS_V2: '/HoneyPotRoutes/v2/getLogs/proxy',

    // V3 HoneyPot endpoints (latest)
    GET_HOSTS_V3: '/HoneyPotRoutes/v3/hosts',
    GET_HOST_DETAILS_V3: '/HoneyPotRoutes/v3/hosts/:ip',
    GET_HOST_RISK_BREAKDOWN_V3: '/HoneyPotRoutes/v3/hosts/:ip/risk-breakdown',
    GET_HOST_EVENTS_V3: '/HoneyPotRoutes/v3/hosts/:ip/events',
    GET_HOST_COMMANDS_V3: '/HoneyPotRoutes/v3/hosts/:ip/commands',
    GET_STATS_V3: '/HoneyPotRoutes/v3/stats',
    GET_HOST_FILTERS_V3: '/HoneyPotRoutes/v3/hosts/filters',
    GET_HOST_TIMELINE_V3: '/HoneyPotRoutes/v3/hosts/:ip/timeline',
    GET_ACTIVITY_TIMELINE_V3: '/HoneyPotRoutes/v3/activity/timeline',
    GET_THREAT_MAP_V3: '/HoneyPotRoutes/v3/threat-map',

    // Exports
    EXPORT_CSV: '/HoneyPotRoutes/export/csv',
    EXPORT_JSON: '/HoneyPotRoutes/export/json',
    EXPORT_STIX: '/HoneyPotRoutes/export/stix',
    EXPORT_PDF: '/HoneyPotRoutes/export/pdf',
    EXPORT_TAXII_PUSH: '/HoneyPotRoutes/export/taxii/push',
    TAXII_DISCOVERY: '/taxii2/',

    // IOC Routes
    IOC_STATS: '/IocRoutes/stats',
    IOC_FEED: '/IocRoutes/feed',
    IOC_FILTERS: '/IocRoutes/filters',
    IOC_SYNC: '/IocRoutes/sync',

    // ── Agent / Infrastructure Routes ──────────────────────────────────────
    // Server overview
    SERVERS_OVERVIEW: '/AdminRoutes/servers/overview',
    SERVER_OVERVIEW: '/AdminRoutes/servers/:serverId/overview',
    SERVER_IMPORTANCE: '/AdminRoutes/servers/:serverId/importance',
    SERVER_HEALTH_ALERTS: '/AdminRoutes/servers/health-alerts',
    SERVER_HEALTH_ALERT_ACK: '/AdminRoutes/servers/health-alerts/:alertId/acknowledge',
    SERVER_HEALTH_ALERTS_ACK_ALL: '/AdminRoutes/servers/health-alerts/acknowledge-all',
    SERVER_MAINTENANCE: '/AdminRoutes/servers/:serverId/maintenance',

    // Agent management
    AGENTS_LIST: '/AdminRoutes/agents',
    AGENT_REGISTER: '/AdminRoutes/agents/register',
    AGENT_DETAIL: '/AdminRoutes/agents/:agentId',
    AGENT_DELETE: '/AdminRoutes/agents/:agentId',
    AGENT_HARD_DELETE: '/AdminRoutes/agents/:agentId/hard',
    AGENT_STATUS: '/AdminRoutes/agents/:agentId/status',
    AGENT_INSTALL_SCRIPT: '/AdminRoutes/agents/:agentId/install-script',

    // Container management
    AGENT_CONTAINERS: '/AdminRoutes/agents/:agentId/containers',
    AGENT_CONTAINER_DETAIL: '/AdminRoutes/agents/:agentId/containers/:containerId',
    AGENT_CONTAINER_START: '/AdminRoutes/agents/:agentId/containers/:containerId/start',
    AGENT_CONTAINER_STOP: '/AdminRoutes/agents/:agentId/containers/:containerId/stop',
    AGENT_CONTAINER_RESTART: '/AdminRoutes/agents/:agentId/containers/:containerId/restart',
    AGENT_CONTAINER_REMOVE: '/AdminRoutes/agents/:agentId/containers/:containerId',
    AGENT_CONTAINER_LOGS: '/AdminRoutes/agents/:agentId/containers/:containerId/logs',

    // Deployment templates
    TEMPLATES_LIST: '/AdminRoutes/templates',
    TEMPLATE_CREATE: '/AdminRoutes/templates',
    TEMPLATE_DETAIL: '/AdminRoutes/templates/:templateId',
    TEMPLATE_UPDATE: '/AdminRoutes/templates/:templateId',
    TEMPLATE_DELETE: '/AdminRoutes/templates/:templateId',

    // Stack deployments
    AGENT_DEPLOY: '/AdminRoutes/agents/:agentId/deploy',
    AGENT_DEPLOYMENTS: '/AdminRoutes/agents/:agentId/deployments',
    DEPLOYMENT_START: '/AdminRoutes/deployments/:deploymentId/start',
    DEPLOYMENT_STOP: '/AdminRoutes/deployments/:deploymentId/stop',
    DEPLOYMENT_REMOVE: '/AdminRoutes/deployments/:deploymentId',

    // Metrics & health
    AGENT_METRICS: '/AdminRoutes/agents/:agentId/metrics',
    AGENT_DOCKER_INFO: '/AdminRoutes/agents/:agentId/docker-info',
    PORTAINER_HEALTH: '/AdminRoutes/portainer/health',
    PLATFORM_SERVICE_HEALTH: '/AdminRoutes/platform/service-health',

    // Notification Center (#01)
    NOTIFICATIONS_LIST: '/AdminRoutes/notifications',
    NOTIFICATIONS_UNREAD_COUNT: '/AdminRoutes/notifications/unread-count',
    NOTIFICATION_READ: '/AdminRoutes/notifications/:notificationId/read',
    NOTIFICATIONS_READ_ALL: '/AdminRoutes/notifications/read-all',

    // Customer Onboarding Progress (#51)
    ONBOARDING_PROGRESS: '/AdminRoutes/onboarding',
    STAFF_ONBOARDING: '/AdminRoutes/staff/onboarding',

    // Incident / case management (#05)
    INCIDENTS_LIST: '/AdminRoutes/incidents',
    INCIDENT_DETAIL: '/AdminRoutes/incidents/:caseId',
    INCIDENT_ASSIGN: '/AdminRoutes/incidents/:caseId/assign',
    INCIDENT_SEVERITY: '/AdminRoutes/incidents/:caseId/severity',
    INCIDENT_STATUS: '/AdminRoutes/incidents/:caseId/status',
    INCIDENT_NOTES: '/AdminRoutes/incidents/:caseId/notes',
    INCIDENT_LINK_ALERT: '/AdminRoutes/incidents/:caseId/links',
    INCIDENT_UNLINK_ALERT: '/AdminRoutes/incidents/:caseId/links/:notificationId',

    // Threat watchlists (#03)
    WATCHLISTS: '/AdminRoutes/watchlists',
    WATCHLIST_ITEM: '/AdminRoutes/watchlists/:itemId',

    // Investigation graph (#13)
    INVESTIGATION_CORRELATE: '/AdminRoutes/investigation/correlate',
    INVESTIGATION_NODE_EDGES: '/AdminRoutes/investigation/graph/:nodeType/:nodeId',
    INVESTIGATION_EDGE_EVIDENCE: '/AdminRoutes/investigation/edge/:linkId',

    // ── Native ASM Scan Routes (/AsmScanRoutes/*) ──────────────────────────
    ASM_BOOTSTRAP: '/AsmScanRoutes/bootstrap',
    ASM_ACTIVE_WORKSPACE: '/AsmScanRoutes/active-workspace',
    ASM_WORKSPACES: '/AsmScanRoutes/workspaces',
    ASM_TARGETS: '/AsmScanRoutes/targets',
    ASM_TARGETS_BULK: '/AsmScanRoutes/targets/bulk',
    ASM_TARGET_SUBMIT_ASSESS: '/AsmScanRoutes/targets/submit-and-assess',
    ASM_TARGET_RISK: '/AsmScanRoutes/targets/:id/risk',
    ASM_TARGET_RESCAN: '/AsmScanRoutes/targets/:id/re-scan',
    ASM_ASSETS: '/AsmScanRoutes/assets',
    ASM_VULNERABILITIES: '/AsmScanRoutes/vulnerabilities',
    ASM_STATISTICS: '/AsmScanRoutes/statistics',
    ASM_WORKERS: '/AsmScanRoutes/workers',

    // ── SIEM & SOAR Integrations Routes (/IntegrationsRoutes/*) ────────────
    INTEGRATIONS_CONNECTORS: '/IntegrationsRoutes/connectors',
    INTEGRATIONS_CONNECTOR: '/IntegrationsRoutes/connectors/:id',
    INTEGRATIONS_PUSH: '/IntegrationsRoutes/connectors/:id/push',
    INTEGRATIONS_FEED: '/IntegrationsRoutes/feed',
    INTEGRATIONS_SOAR_ALERTS: '/IntegrationsRoutes/soar/alerts',
    INTEGRATIONS_HEALTH: '/IntegrationsRoutes/health',

    // Alert Rules (Severity & Source Routing to Email / Slack / Webhooks)
    ALERT_RULES: '/AdminRoutes/alert-rules',
    ALERT_RULE: '/AdminRoutes/alert-rules/:ruleId',
    ALERT_RULE_TEST: '/AdminRoutes/alert-rules/:ruleId/test',
    ALERT_RULE_DELIVERIES: '/AdminRoutes/alert-rules/:ruleId/deliveries',

    // Threat Research Publications (Public + Dashboard + Staff Editorial Studio)
    PUBLIC_RESEARCH: '/PublicRoutes/research',
    PUBLIC_RESEARCH_DETAIL: '/PublicRoutes/research/:slug',
    RESEARCH_LIST: '/AdminRoutes/research',
    RESEARCH_DETAIL: '/AdminRoutes/research/:slug',
    STAFF_RESEARCH: '/AdminRoutes/staff/research',
    STAFF_RESEARCH_DETAIL: '/AdminRoutes/staff/research/:articleId',
    STAFF_RESEARCH_REVIEW: '/AdminRoutes/staff/research/:articleId/review',
    STAFF_RESEARCH_PUBLISH: '/AdminRoutes/staff/research/:articleId/publish',
    STAFF_RESEARCH_ARCHIVE: '/AdminRoutes/staff/research/:articleId/archive',
} as const;

export const AUTH_CONFIG = {
    TOKEN_KEY: 'admin-auth-token',
    TOKEN_EXPIRES_KEY: 'admin-auth-token-expires',
    TOKEN_HEADER: 'authtoken',
    SUPER_ADMIN_TOKEN_KEY: 'superadmin-auth-token',
} as const;
