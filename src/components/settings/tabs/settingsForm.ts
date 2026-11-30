import type { z } from 'zod';
import type { settingsSchema } from '../../../lib/validations';

/** The settings form's values (useForm with zodResolver(settingsSchema) in Settings.tsx): one name for the tabs' props. */
export type SettingsFormValues = z.input<typeof settingsSchema>;
