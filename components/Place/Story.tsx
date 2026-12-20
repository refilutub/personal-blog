import Image from 'next/image';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Photo } from '@/lib/places';

/** The Markdown text of a place. `![caption](photo.jpg)` shows a photo from its folder. */
export default function Story({ body, images }: { body: string; images: Photo[] }) {
    if (!body) return null;
    return (
        <div className="story">
            <Markdown
                remarkPlugins={[remarkGfm]}
                components={{
                    img: ({ src, alt }) => {
                        const name = typeof src === 'string' ? decodeURIComponent(src).replace(/^\.\//, '') : '';
                        const image = images.find((item) => item.name === name);
                        return image
                            ? <Image src={image.url} alt={alt ?? ''} width={760} height={507} />
                            : null;
                    },
                }}
            >
                {body}
            </Markdown>
        </div>
    );
}
