from langchain_core.messages import HumanMessage
from langgraph.types import Command

from app.agent.state import Turn


def run_turn(graph, thread_id: str, message: str, turn: Turn) -> None:
    """One user message. Resumes the paused graph when a confirmation is waiting."""
    config = {"configurable": {"thread_id": thread_id}, "recursion_limit": 40}
    waiting = bool(graph.get_state(config).interrupts)
    payload = Command(resume=message) if waiting else {"messages": [HumanMessage(message)]}
    graph.invoke(payload, config, context=turn)
