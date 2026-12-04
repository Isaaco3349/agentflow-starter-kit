# AgentFlow Core Requirements

## Introduction
Build a reusable, framework-independent TypeScript engine for permissioned agent workflows.

### Requirement 1: Typed workflow requests
**User Story:** As an application developer, I want a typed request model so that different applications can use the same workflow engine.

#### Acceptance criteria
1. WHEN an application creates a request, THE CORE SHALL assign a unique request ID and creation timestamp.
2. THE CORE SHALL support payment and task request payloads through a discriminated union.
3. THE CORE SHALL reject malformed required fields before policy evaluation.

### Requirement 2: Policy evaluation
**User Story:** As an administrator, I want requests evaluated against explicit policies so that actions stay within configured limits.

#### Acceptance criteria
1. WHEN a payment request exceeds its per-transaction cap, THE CORE SHALL deny it.
2. WHEN a payment request would exceed the daily limit, THE CORE SHALL deny it.
3. WHEN a payment recipient is not allowlisted and an allowlist is enforced, THE CORE SHALL deny it.
4. WHEN a request is within policy but requires review, THE CORE SHALL mark it as requiring human approval.
5. THE CORE SHALL return a human-readable reason for every policy decision.

### Requirement 3: Human approval
**User Story:** As an owner, I want to approve or reject sensitive requests before execution.

#### Acceptance criteria
1. WHEN an eligible request is submitted, THE CORE SHALL place it in `pending_approval`.
2. WHEN an authorized demo owner approves it, THE CORE SHALL move it to `approved`.
3. WHEN an owner rejects it, THE CORE SHALL move it to `rejected`.
4. THE CORE SHALL prevent approval of a request that is not awaiting approval.
5. THE CORE SHALL record the actor and timestamp for each decision.

### Requirement 4: Controlled execution
**User Story:** As an owner, I want only approved requests to execute.

#### Acceptance criteria
1. WHEN execution is requested for a non-approved request, THE CORE SHALL reject the attempt.
2. WHEN execution succeeds through a demo adapter, THE CORE SHALL mark the request `executed`.
3. WHEN execution fails, THE CORE SHALL preserve the failure outcome and make it visible.
4. THE CORE SHALL prevent duplicate execution of the same request.

### Requirement 5: Audit events
**User Story:** As an auditor, I want a chronological record of important workflow events.

#### Acceptance criteria
1. THE CORE SHALL record request creation, policy decision, approval/rejection, execution attempt, and execution result.
2. EACH event SHALL include an event ID, request ID, timestamp, actor, event type, and summary.
3. THE CORE SHALL expose events in chronological order.
