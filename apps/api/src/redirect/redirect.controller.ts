import { Controller, Get, HttpStatus, Param, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { LinksService } from "../links/links.service";
import { LinkCache } from "../links/link-cache.service";
import { ClicksService } from "../links/clicks.service";

const NOT_FOUND_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Link not found · Atlinky</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f6f7f9; color: #1d2330; }
    main { max-width: 420px; padding: 24px; text-align: center; }
    a { color: #1f54d6; }
  </style>
</head>
<body>
  <main>
    <h1>This link does not exist</h1>
    <p>The short link may have been mistyped, removed, or disabled.</p>
    <p><a href="/">Go to Atlinky</a></p>
  </main>
</body>
</html>`;

@Controller("r")
export class RedirectController {
  constructor(
    private readonly links: LinksService,
    private readonly cache: LinkCache,
    private readonly clicks: ClicksService,
  ) {}

  @Get(":slug")
  async redirect(
    @Param("slug") slug: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    let target = await this.cache.get(slug);
    if (!target) {
      const row = await this.links.findActiveBySlug(slug);
      if (!row) {
        // Short links are opened in a browser, so answer with a readable page.
        res.status(HttpStatus.NOT_FOUND).type("html").send(NOT_FOUND_PAGE);
        return;
      }
      target = { id: row.id, target_url: row.target_url };
      await this.cache.set(slug, row);
    }
    this.clicks.record(target.id, req);
    res.redirect(HttpStatus.FOUND, target.target_url);
  }
}
