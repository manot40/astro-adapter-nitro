import { defineConfig } from 'astro/config';

export default defineConfig({
	output: 'server',
	security: {
		allowedDomains: [
			{
				hostname: 'abc.xyz',
				port: '444'
			},
			{
				hostname: 'legitimate.example.com'
			},
			{
				hostname: 'localhost',
				port: '3000'
			}
		]
	}
});