<?php

namespace App\Services;

/**
 * Converts TipTap JSON documents (the editor source) into plain text,
 * Markdown, and simple HTML.
 *
 * Markdown is a STORAGE / EXPORT format only — it never appears in the
 * user interface. Users always edit in the Word-like WYSIWYG editor.
 *
 * Note links are `noteLink` nodes carrying the target note's immutable
 * id. When rendering for a specific reader, a resolver decides whether
 * the link may be shown; unauthorized links render as the generic
 * "غير متاح" (not available) — never the target's title.
 */
class DocumentContentService
{
    public const UNAVAILABLE = 'غير متاح';

    /** Plain text of the whole document (for Phase 4 search indexing). */
    public function toPlainText(array $doc): string
    {
        $parts = [];
        foreach ($doc['content'] ?? [] as $node) {
            $text = trim($this->nodeText($node));
            if ($text !== '') {
                $parts[] = $text;
            }
        }

        return implode("\n", $parts);
    }

    /** IDs of notes linked from this document via [[links]]. */
    public function extractLinkTargetIds(array $doc): array
    {
        $ids = [];
        $this->walk($doc, function (array $node) use (&$ids) {
            if (($node['type'] ?? null) === 'noteLink' && isset($node['attrs']['noteId'])) {
                $ids[] = (int) $node['attrs']['noteId'];
            }
        });

        return array_values(array_unique($ids));
    }

    /** IDs of stored files embedded as images (`fileImage` nodes) inside this document. */
    public function extractFileImageIds(array $doc): array
    {
        $ids = [];
        $this->walk($doc, function (array $node) use (&$ids) {
            if (($node['type'] ?? null) === 'fileImage' && isset($node['attrs']['fileId'])) {
                $id = (int) $node['attrs']['fileId'];
                if ($id > 0) {
                    $ids[] = $id;
                }
            }
        });

        return array_values(array_unique($ids));
    }

    /**
     * Markdown export. $linkResolver(int $noteId, string $title): ?string
     * returns the visible label for an authorized link, or null when the
     * reader may not see it (renders as the generic "not available").
     */
    public function toMarkdown(array $doc, callable $linkResolver, ?callable $fileImageResolver = null): string
    {
        $blocks = [];
        foreach ($doc['content'] ?? [] as $node) {
            $blocks[] = $this->blockMarkdown($node, $linkResolver, 0, $fileImageResolver);
        }

        return trim(implode("\n\n", array_filter($blocks, fn ($b) => $b !== '')))."\n";
    }

    /** Simple HTML export (used for PDF). Same link rule as Markdown. */
    public function toHtml(array $doc, callable $linkResolver, ?callable $fileImageResolver = null): string
    {
        $blocks = [];
        foreach ($doc['content'] ?? [] as $node) {
            $blocks[] = $this->blockHtml($node, $linkResolver, $fileImageResolver);
        }

        return implode("\n", array_filter($blocks, fn ($b) => $b !== ''));
    }

    /**
     * Replace the template placeholders in every text node. Only the 4
     * approved placeholders ({date} {user} {department} {title}) plus
     * field references ({field:name}) are ever passed in $values.
     */
    public function replacePlaceholders(array $doc, array $values): array
    {
        if (isset($doc['text']) && is_string($doc['text'])) {
            $doc['text'] = strtr($doc['text'], $values);
        }
        foreach (['content'] as $key) {
            if (isset($doc[$key]) && is_array($doc[$key])) {
                foreach ($doc[$key] as $i => $child) {
                    if (is_array($child)) {
                        $doc[$key][$i] = $this->replacePlaceholders($child, $values);
                    }
                }
            }
        }

        return $doc;
    }

    // -- internals ------------------------------------------------------

    private function walk(array $node, callable $visit): void
    {
        $visit($node);
        foreach ($node['content'] ?? [] as $child) {
            if (is_array($child)) {
                $this->walk($child, $visit);
            }
        }
    }

    private function nodeText(array $node): string
    {
        if (($node['type'] ?? null) === 'text') {
            return (string) ($node['text'] ?? '');
        }
        if (($node['type'] ?? null) === 'noteLink') {
            return (string) ($node['attrs']['title'] ?? '');
        }
        if (($node['type'] ?? null) === 'hardBreak') {
            return "\n";
        }
        $parts = [];
        foreach ($node['content'] ?? [] as $child) {
            $parts[] = $this->nodeText($child);
        }
        $separator = in_array($node['type'] ?? '', ['tableRow'], true) ? ' | ' : '';

        return implode($separator, $parts);
    }

    private function inlineMarkdown(array $node, callable $linkResolver): string
    {
        $type = $node['type'] ?? '';
        if ($type === 'text') {
            $text = (string) ($node['text'] ?? '');
            foreach ($node['marks'] ?? [] as $mark) {
                $text = match ($mark['type'] ?? '') {
                    'bold' => "**{$text}**",
                    'italic' => "*{$text}*",
                    'strike' => "~~{$text}~~",
                    'code' => "`{$text}`",
                    'link' => '['.$text.']('.($mark['attrs']['href'] ?? '').')',
                    default => $text,
                };
            }

            return $text;
        }
        if ($type === 'noteLink') {
            $label = $linkResolver((int) ($node['attrs']['noteId'] ?? 0), (string) ($node['attrs']['title'] ?? ''));

            return $label === null ? self::UNAVAILABLE : "[{$label}]";
        }
        if ($type === 'hardBreak') {
            return "  \n";
        }
        $out = '';
        foreach ($node['content'] ?? [] as $child) {
            $out .= $this->inlineMarkdown($child, $linkResolver);
        }

        return $out;
    }

    private function blockMarkdown(array $node, callable $linkResolver, int $depth = 0, ?callable $fileImageResolver = null): string
    {
        $type = $node['type'] ?? '';
        $inline = fn () => $this->inlineChildrenMarkdown($node, $linkResolver);

        switch ($type) {
            case 'heading':
                $level = (int) ($node['attrs']['level'] ?? 1);

                return str_repeat('#', max(1, min(6, $level))).' '.$inline();
            case 'paragraph':
                return $inline();
            case 'bulletList':
            case 'orderedList':
                $lines = [];
                $i = 1;
                foreach ($node['content'] ?? [] as $item) {
                    $marker = $type === 'bulletList' ? '-' : ($i++).'.';
                    $lines[] = str_repeat('  ', $depth).$marker.' '.$this->listItemMarkdown($item, $linkResolver, $depth, $fileImageResolver);
                }

                return implode("\n", $lines);
            case 'blockquote':
                return '> '.$inline();
            case 'codeBlock':
                return "```\n".$this->nodeText($node)."\n```";
            case 'horizontalRule':
                return '---';
            case 'table':
                return $this->tableMarkdown($node, $linkResolver);
            case 'image':
                return '!['.($node['attrs']['alt'] ?? '').']('.($node['attrs']['src'] ?? '').')';
            case 'fileImage':
                $fileId = (int) ($node['attrs']['fileId'] ?? 0);
                $alt = (string) ($node['attrs']['alt'] ?? '');
                $resolved = $fileImageResolver !== null ? $fileImageResolver($fileId, $alt) : null;
                if ($resolved === null) {
                    return self::UNAVAILABLE;
                }

                return '!['.($resolved['alt'] ?? '').'](file:'.$fileId.')';
            default:
                return $inline();
        }
    }

    private function inlineChildrenMarkdown(array $node, callable $linkResolver): string
    {
        $out = '';
        foreach ($node['content'] ?? [] as $child) {
            $out .= $this->inlineMarkdown($child, $linkResolver);
        }

        return $out;
    }

    private function listItemMarkdown(array $item, callable $linkResolver, int $depth, ?callable $fileImageResolver = null): string
    {
        $parts = [];
        foreach ($item['content'] ?? [] as $child) {
            if (in_array($child['type'] ?? '', ['bulletList', 'orderedList'], true)) {
                $parts[] = "\n".$this->blockMarkdown($child, $linkResolver, $depth + 1, $fileImageResolver);
            } else {
                $parts[] = $this->inlineChildrenMarkdown($child, $linkResolver);
            }
        }

        return implode(' ', $parts);
    }

    private function tableMarkdown(array $node, callable $linkResolver): string
    {
        $rows = [];
        foreach ($node['content'] ?? [] as $row) {
            $cells = [];
            foreach ($row['content'] ?? [] as $cell) {
                $cells[] = trim($this->inlineChildrenMarkdown($cell, $linkResolver));
            }
            $rows[] = '| '.implode(' | ', $cells).' |';
            if (count($rows) === 1) {
                $rows[] = '| '.implode(' | ', array_fill(0, count($cells), '---')).' |';
            }
        }

        return implode("\n", $rows);
    }

    private function inlineHtml(array $node, callable $linkResolver): string
    {
        $type = $node['type'] ?? '';
        if ($type === 'text') {
            $text = htmlspecialchars((string) ($node['text'] ?? ''), ENT_QUOTES, 'UTF-8');
            foreach ($node['marks'] ?? [] as $mark) {
                $text = match ($mark['type'] ?? '') {
                    'bold' => "<strong>{$text}</strong>",
                    'italic' => "<em>{$text}</em>",
                    'strike' => "<s>{$text}</s>",
                    'code' => "<code>{$text}</code>",
                    'link' => '<a href="'.htmlspecialchars((string) ($mark['attrs']['href'] ?? ''), ENT_QUOTES, 'UTF-8').'">'.$text.'</a>',
                    default => $text,
                };
            }

            return $text;
        }
        if ($type === 'noteLink') {
            $label = $linkResolver((int) ($node['attrs']['noteId'] ?? 0), (string) ($node['attrs']['title'] ?? ''));

            return $label === null
                ? '<span class="unavailable">'.self::UNAVAILABLE.'</span>'
                : '<span class="note-link">'.htmlspecialchars($label, ENT_QUOTES, 'UTF-8').'</span>';
        }
        if ($type === 'hardBreak') {
            return '<br>';
        }
        $out = '';
        foreach ($node['content'] ?? [] as $child) {
            $out .= $this->inlineHtml($child, $linkResolver);
        }

        return $out;
    }

    private function inlineChildrenHtml(array $node, callable $linkResolver): string
    {
        $out = '';
        foreach ($node['content'] ?? [] as $child) {
            $out .= $this->inlineHtml($child, $linkResolver);
        }

        return $out;
    }

    private function blockHtml(array $node, callable $linkResolver, ?callable $fileImageResolver = null): string
    {
        $type = $node['type'] ?? '';
        switch ($type) {
            case 'heading':
                $level = max(1, min(6, (int) ($node['attrs']['level'] ?? 1)));

                return "<h{$level}>".$this->inlineChildrenHtml($node, $linkResolver)."</h{$level}>";
            case 'paragraph':
                return '<p>'.$this->inlineChildrenHtml($node, $linkResolver).'</p>';
            case 'bulletList':
            case 'orderedList':
                $tag = $type === 'bulletList' ? 'ul' : 'ol';
                $items = '';
                foreach ($node['content'] ?? [] as $item) {
                    $items .= '<li>'.$this->inlineChildrenHtml($item, $linkResolver).'</li>';
                }

                return "<{$tag}>{$items}</{$tag}>";
            case 'blockquote':
                return '<blockquote>'.$this->inlineChildrenHtml($node, $linkResolver).'</blockquote>';
            case 'codeBlock':
                return '<pre>'.htmlspecialchars($this->nodeText($node), ENT_QUOTES, 'UTF-8').'</pre>';
            case 'horizontalRule':
                return '<hr>';
            case 'table':
                $rows = '';
                foreach ($node['content'] ?? [] as $row) {
                    $rows .= '<tr>';
                    foreach ($row['content'] ?? [] as $cell) {
                        $cellTag = ($cell['type'] ?? '') === 'tableHeader' ? 'th' : 'td';
                        $rows .= "<{$cellTag}>".$this->inlineChildrenHtml($cell, $linkResolver)."</{$cellTag}>";
                    }
                    $rows .= '</tr>';
                }

                return "<table>{$rows}</table>";
            case 'image':
                return '<img src="'.htmlspecialchars((string) ($node['attrs']['src'] ?? ''), ENT_QUOTES, 'UTF-8').'" alt="'.htmlspecialchars((string) ($node['attrs']['alt'] ?? ''), ENT_QUOTES, 'UTF-8').'">';
            case 'fileImage':
                $fileId = (int) ($node['attrs']['fileId'] ?? 0);
                $alt = (string) ($node['attrs']['alt'] ?? '');
                $resolved = $fileImageResolver !== null ? $fileImageResolver($fileId, $alt) : null;
                if ($resolved === null) {
                    return '<p><span class="unavailable">'.self::UNAVAILABLE.'</span></p>';
                }

                return '<img src="'.htmlspecialchars((string) ($resolved['src'] ?? ''), ENT_QUOTES, 'UTF-8').'" alt="'.htmlspecialchars((string) ($resolved['alt'] ?? ''), ENT_QUOTES, 'UTF-8').'" style="max-width:100%;height:auto;">';
            default:
                return $this->inlineChildrenHtml($node, $linkResolver);
        }
    }
}
