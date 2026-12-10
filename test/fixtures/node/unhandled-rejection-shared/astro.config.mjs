import { defineConfig, logHandlers } from 'astro/config';

export default defineConfig({
	output: 'server',
	logger: logHandlers.json(),
});
