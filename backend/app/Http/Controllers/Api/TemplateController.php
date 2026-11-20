<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreTemplateRequest;
use App\Http\Requests\SuggestTemplateRequest;
use App\Http\Requests\UpdateTemplateRequest;
use App\Http\Resources\TemplateResource;
use App\Models\Template;
use App\Models\TemplateSuggestion;
use App\Services\AuditService;
use App\Services\AuthorizationService;
use App\Services\TemplateService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Note templates (Module 2). Everyone sees active templates and may
 * suggest new ones; only the System Administrator / Knowledge Manager
 * create, edit (versioned), and retire definitions.
 */
class TemplateController extends Controller
{
    public function __construct(
        private AuthorizationService $authz,
        private AuditService $audit,
        private TemplateService $templates,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'templates.view')) {
            return $this->forbidden();
        }

        $query = Template::query()->orderBy('name');
        if (! ($request->boolean('all') && $this->authz->can($user, 'templates.manage'))) {
            $query->where('status', Template::STATUS_ACTIVE);
        }

        return response()->json(['data' => TemplateResource::collection($query->get())]);
    }

    public function show(Request $request, Template $template): JsonResponse
    {
        $user = $request->user();
        if ($template->isRetired() && ! $this->authz->can($user, 'templates.manage')) {
            return $this->notFound();
        }
        if (! $this->authz->can($user, 'templates.view')) {
            return $this->forbidden();
        }

        return response()->json(['data' => new TemplateResource($template)]);
    }

    public function store(StoreTemplateRequest $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'templates.manage')) {
            return $this->forbidden();
        }

        $template = $this->templates->create($user, $request->validated());

        $this->audit->record($user, 'template.created', 'template', $template->id, [
            'key' => $template->key,
        ], $request);

        return response()->json(['data' => new TemplateResource($template)], 201);
    }

    public function update(UpdateTemplateRequest $request, Template $template): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'templates.manage')) {
            return $this->forbidden();
        }

        $template = $this->templates->update($user, $template, $request->validated());

        $this->audit->record($user, 'template.updated', 'template', $template->id, [
            'version' => $template->version,
        ], $request);

        return response()->json(['data' => new TemplateResource($template)]);
    }

    public function retire(Request $request, Template $template): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'templates.manage')) {
            return $this->forbidden();
        }

        $template->update(['status' => Template::STATUS_RETIRED]);
        $this->audit->record($user, 'template.retired', 'template', $template->id, [
            'key' => $template->key,
        ], $request);

        return response()->json(['data' => new TemplateResource($template->fresh())]);
    }

    public function versions(Request $request, Template $template): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'templates.manage')) {
            return $this->forbidden();
        }

        $versions = $template->versions()->orderByDesc('version')->get()
            ->map(fn ($v) => [
                'id' => $v->id,
                'version' => $v->version,
                'name' => $v->name,
                'description' => $v->description,
                'fields' => $v->fields,
                'structure' => $v->structure,
                'changed_by' => $v->changed_by,
                'created_at' => $v->created_at?->toISOString(),
            ]);

        return response()->json(['data' => $versions]);
    }

    public function suggest(SuggestTemplateRequest $request): JsonResponse
    {
        $user = $request->user();
        if (! $this->authz->can($user, 'templates.suggest')) {
            return $this->forbidden();
        }

        $suggestion = TemplateSuggestion::create([
            'user_id' => $user->id,
            'name' => $request->validated()['name'],
            'description' => $request->validated()['description'] ?? null,
            'fields' => $request->validated()['fields'] ?? null,
        ]);

        $this->audit->record($user, 'template.suggested', 'template_suggestion', $suggestion->id, [
            'name' => $suggestion->name,
        ], $request);

        return response()->json(['data' => [
            'id' => $suggestion->id,
            'name' => $suggestion->name,
            'description' => $suggestion->description,
            'fields' => $suggestion->fields,
            'status' => $suggestion->status,
            'created_at' => $suggestion->created_at?->toISOString(),
        ]], 201);
    }

    public function suggestions(Request $request): JsonResponse
    {
        if (! $this->authz->can($request->user(), 'templates.manage')) {
            return $this->forbidden();
        }

        $suggestions = TemplateSuggestion::with('user')->orderByDesc('created_at')->get()
            ->map(fn (TemplateSuggestion $s) => [
                'id' => $s->id,
                'name' => $s->name,
                'description' => $s->description,
                'fields' => $s->fields,
                'status' => $s->status,
                'user_id' => $s->user_id,
                'user_name' => $s->user?->full_name,
                'created_at' => $s->created_at?->toISOString(),
            ]);

        return response()->json(['data' => $suggestions]);
    }

    private function forbidden(): JsonResponse
    {
        return response()->json([
            'code' => 'forbidden',
            'message' => 'You are not allowed to do this.',
        ], 403);
    }

    private function notFound(): JsonResponse
    {
        return response()->json([
            'code' => 'not_found',
            'message' => 'Not available.',
        ], 404);
    }
}
