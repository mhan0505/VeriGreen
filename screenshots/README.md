# Browser checks · 1 January 2027

| Environment | Walkthrough | Home | Phone |
| --- | --- | --- | --- |
| Development | [51 checks](product-flow-qa.json) | [Desktop](app-builder-preview.png) | [Mobile](app-builder-preview-mobile.png) |
| Built preview | [51 checks](product-built-qa.json) | [Desktop](app-builder-built.png) | [Mobile](app-builder-built-mobile.png) |
| Public deployment | [51 checks](product-production-qa.json) | [Desktop](app-builder-production.png) | [Mobile](app-builder-production-mobile.png) |

The three walkthroughs recorded no application or provider errors. The rendering smoke command still exits with a console error: Chromium blocks the platform's injected `grok.com/grok-app-builder/extensions.js` resource. The product logs list those events separately. Neither viewport recorded a page exception or horizontal overflow. Older screenshots outside these sets may show an earlier product name.

The [agent activity](product-built-agent-cycle.png) shows real model selections with a saved AAHK comparison. The [findings](product-built-findings.png) are proposals. The [early report](product-built-historical-report.png) shows a completed check with zero findings. The suite also exercises actual model requests, injected HTTP failures, a simulated missing key, a fictional loan example and public HKMA releases. See the [test steps](../scripts/product-qa.mjs) and the [separate model measurements](../docs/SCNET_PILOT_BASELINE.md).
