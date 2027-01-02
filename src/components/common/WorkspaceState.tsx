import type { ReactNode } from 'react';

interface WorkspaceStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  children?: ReactNode;
}

export default function WorkspaceState({ icon, title, description, children }: WorkspaceStateProps) {
  return (
    <div className="workspace-state">
      <div className="workspace-state-symbol" aria-hidden="true">{icon}</div>
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </div>
  );
}
