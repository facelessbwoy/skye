// In its own file to avoid circular dependencies
export const FILE_EDIT_TOOL_NAME = 'Edit'

// Permission pattern for granting session-level access to the project's .skye/ folder
export const SKYE_FOLDER_PERMISSION_PATTERN = '/.skye/**'

// Permission pattern for granting session-level access to the global ~/.skye/ folder
export const GLOBAL_SKYE_FOLDER_PERMISSION_PATTERN = '~/.skye/**'

export const FILE_UNEXPECTEDLY_MODIFIED_ERROR =
  'File has been unexpectedly modified. Read it again before attempting to write it.'
