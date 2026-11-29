CREATE TABLE demo_workspace (
  id UUID PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE stock (
  workspace UUID NOT NULL REFERENCES demo_workspace ON DELETE CASCADE,
  company TEXT NOT NULL CHECK (company IN ('ANDES','COSTA')),
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  units INTEGER NOT NULL CHECK (units >= 0),
  revision BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (workspace, company, sku)
);
CREATE TABLE adjustment (
  id UUID PRIMARY KEY,
  workspace UUID NOT NULL,
  company TEXT NOT NULL,
  sku TEXT NOT NULL,
  expected_revision BIGINT NOT NULL,
  before_units INTEGER NOT NULL,
  target_units INTEGER NOT NULL CHECK (target_units >= 0),
  reason TEXT NOT NULL,
  requested_by TEXT NOT NULL,
  approved_by TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED')),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  approved_at TIMESTAMPTZ,
  FOREIGN KEY (workspace, company, sku) REFERENCES stock ON DELETE CASCADE
);
CREATE INDEX adjustment_scope ON adjustment (workspace, company, requested_at DESC);
