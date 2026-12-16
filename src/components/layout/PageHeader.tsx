import { ReactNode } from 'react';
import { Calendar, ChevronRight } from 'lucide-react';

interface BreadcrumbItem {
  label: string;
  id?: string;
}

interface PageHeaderProps {
  breadcrumbs: BreadcrumbItem[];
  title: string;
  description?: string;
  timeRange?: string;
  actions?: ReactNode;
  filters?: ReactNode;
}

export default function PageHeader({
  breadcrumbs,
  title,
  description,
  timeRange,
  actions,
  filters,
}: PageHeaderProps) {
  return (
    <section className="at-page-header">
      <div className="at-page-header-inner">
        <div className="at-page-title-row">
          <div className="at-page-heading">
            <div className="at-page-heading-top">
              <h1>{title}</h1>
              {timeRange && (
                <div className="at-range-pill-mobile" title="Telemetry window">
                  <Calendar size={11} />
                  <span>{timeRange}</span>
                </div>
              )}
            </div>
            {description && <p>{description}</p>}
          </div>

          {(timeRange || actions) && (
            <div className="at-page-actions">
              {timeRange && (
                <div className="at-range-control at-range-control--desktop" style={{ cursor: 'default' }} title="Telemetry window">
                  <Calendar size={13} />
                  <span>{timeRange}</span>
                </div>
              )}
              {actions}
            </div>
          )}
        </div>

        {filters && <div className="at-page-filters">{filters}</div>}
      </div>
    </section>
  );
}
