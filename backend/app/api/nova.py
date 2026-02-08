"""
Nova AI API endpoints
Proxies requests to Amazon Nova models
"""

import base64
from fastapi import APIRouter, HTTPException, UploadFile, File
from pydantic import BaseModel

from app.services.nova import NovaService
from app.services.agent import AgentService
from app.services.nova_act_service import NovaActService

router = APIRouter()
nova_service = NovaService()
agent_service = AgentService()
nova_act_service = NovaActService()


# Schemas
class IntentRequest(BaseModel):
    command: str


class IntentResponse(BaseModel):
    action: str
    target: str | None = None
    data: dict | None = None
    confidence: float


class ImageRequest(BaseModel):
    image: str  # base64 encoded
    prompt: str | None = None


class ImageResponse(BaseModel):
    description: str


class ContentResponse(BaseModel):
    content: str


class ElementsResponse(BaseModel):
    elements: list[dict]


class TTSRequest(BaseModel):
    text: str


class SummarizeRequest(BaseModel):
    text: str


class SummarizeResponse(BaseModel):
    summary: str


class TaskPlanRequest(BaseModel):
    task: str
    pageContext: dict | None = None


class ActionRequest(BaseModel):
    action: dict
    pageContext: dict | None = None


class AgentStepRequest(BaseModel):
    task: str
    screenshot: str  # base64 encoded screenshot
    elements: list[dict] = []
    step_number: int = 1
    history: list[dict] = []


class AgentStepResponse(BaseModel):
    action: str
    target: str = ""
    value: str = ""
    done: bool = False
    thought: str = ""
    speak: str = ""


class AgentResearchRequest(BaseModel):
    task: str
    starting_url: str | None = None


class AgentResearchResponse(BaseModel):
    success: bool
    result: str
    url: str = ""


# Endpoints
@router.post("/parse-intent", response_model=IntentResponse)
async def parse_intent(request: IntentRequest):
    """Parse user intent from voice command using Nova Lite"""
    try:
        intent = await nova_service.parse_intent(request.command)
        return intent
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/describe-image", response_model=ImageResponse)
async def describe_image(request: ImageRequest):
    """Describe an image using Nova Multimodal"""
    try:
        description = await nova_service.describe_image(
            request.image,
            request.prompt or "Describe this webpage for a visually impaired user.",
        )
        return ImageResponse(description=description)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/extract-content", response_model=ContentResponse)
async def extract_content(request: ImageRequest):
    """Extract main content from a page screenshot"""
    try:
        content = await nova_service.extract_content(
            request.image,
            request.prompt or "Extract the main text content from this webpage.",
        )
        return ContentResponse(content=content)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/get-elements", response_model=ElementsResponse)
async def get_elements(request: ImageRequest):
    """Get interactive elements from a page screenshot"""
    try:
        elements = await nova_service.get_interactive_elements(
            request.image,
            request.prompt or "Identify all interactive elements on this page.",
        )
        return ElementsResponse(elements=elements)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/tts")
async def text_to_speech(request: TTSRequest):
    """Convert text to speech using Nova Sonic"""
    try:
        audio_data = await nova_service.text_to_speech(request.text)
        return {
            "audio": base64.b64encode(audio_data).decode("utf-8"),
            "format": "mp3",
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/stt")
async def speech_to_text(audio: UploadFile = File(...)):
    """Convert speech to text using Nova Sonic"""
    try:
        audio_data = await audio.read()
        transcript = await nova_service.speech_to_text(audio_data)
        return {"transcript": transcript}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/summarize", response_model=SummarizeResponse)
async def summarize_text(request: SummarizeRequest):
    """Summarize page text using Nova Lite"""
    try:
        summary = await nova_service.summarize_text(request.text)
        return SummarizeResponse(summary=summary)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/plan-task")
async def plan_task(request: TaskPlanRequest):
    """Plan a multi-step task using Nova Lite"""
    try:
        steps = await nova_service.plan_task(request.task, request.pageContext)
        return {"steps": steps}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/execute-action")
async def execute_action(request: ActionRequest):
    """Execute a UI action using Nova Act"""
    try:
        result = await nova_service.execute_action(request.action, request.pageContext)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Agent Endpoints ──────────────────────────────────────────────


@router.post("/agent/step", response_model=AgentStepResponse)
async def agent_step(request: AgentStepRequest):
    """Run one step of the in-browser agent loop.
    The extension sends a screenshot + elements, this returns the next action."""
    try:
        result = await agent_service.step(
            task=request.task,
            screenshot_b64=request.screenshot,
            elements=request.elements,
            step_number=request.step_number,
            history=request.history,
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/agent/research", response_model=AgentResearchResponse)
async def agent_research(request: AgentResearchRequest):
    """Run a server-side research task using Nova Act with a headless browser.
    Used for tasks that don't need the user's current browser session."""
    try:
        result = await nova_act_service.research(
            task=request.task,
            starting_url=request.starting_url,
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
