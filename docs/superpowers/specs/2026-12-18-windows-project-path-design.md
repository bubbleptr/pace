# Windows project path support

## Problem

The installed Windows application rejects selected drive-letter paths because the project registry accepts only paths starting with `/`. The add-project handler also leaves failures unreported.

## Design

Normalize absolute Windows drive paths and UNC share paths as well as existing POSIX paths. Preserve the drive or UNC share root when resolving `.` and `..`; reject drive-relative and incomplete UNC paths. Preserve POSIX behavior, persisted project identity, and route compatibility. Derive a sensible display name for roots.

Report directory selection and registry errors through the existing UI error mechanism. Cancelling the chooser is not an error.

## Verification

Add tests for Windows drive and UNC paths, roots, dot segments, invalid paths, duplicate selection, and existing POSIX paths. Cover adding a selected Windows directory and reporting an error in the app frame. Run the affected tests, typecheck and lint. Do not modify installed data, package, or push.
