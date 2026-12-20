Just learning Next.js with a focus on the frontend side. Exploring pages, components, styling, and everything in between.
## Adding a place to /been

Stories and photos are not in this repository. They live in a folder of their own, set with `CONTENT_DIR`,
as `places/<slug>/index.md` with the photos next to it:

- **On your computer:** put `CONTENT_DIR=/path/to/content` in `.env.local`.
- **In Docker:** the container reads `/data/content`. The deploy mounts `~/maaks-content` from the server there.

Run `npm run dev`, open http://localhost:3000/been and use the yellow button to add a place. Click a pin or
highlight without a story, or use the list button, to edit and delete. Deleted places move to `.trash` in the
places folder. Editing only works on your own computer.

To publish, set `PUBLISH_TARGET=user@server:maaks-content/` in `.env.local` and run `npm run publish-stories`.
It makes the server match your folder, and asks first if that deletes anything there.

Every place is a plain file, so you can also write `places/<slug>/index.md` by hand, with photos next to it:

```md
---
title: Kraków
coordinates: [19.94, 50.06] # longitude, latitude
visited: [2023-05, 2025-08] # optional, one date or a list: year, month or day
photos: [2.jpg, 1.jpg]      # optional, defaults to every image in the folder
---
The story, in Markdown. ![A caption](3.jpg) shows a photo inside the text.
```

To write about one visit separately, add a file named after its date, such as `2025-08.md`, to the same folder. It
can have a header with its own `photos`:

```md
---
photos: [4.jpg]
---
The story of this visit.
```

The region and country are highlighted automatically. A place can be opened once it has text or photos.
Use `type: region` or `type: country` for an entry about a whole region or country, which gets no pin.

Pushing to `master` deploys the site; see [deploy/README.md](deploy/README.md).

`npm run map:data` rebuilds the shapes in `data/geo`. It is only needed when borders or region names change.
