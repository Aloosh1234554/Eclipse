"""Permission checks shared by the API and gateway handlers."""

import discord


def manager(member):
    return bool(
        member and (member.guild_permissions.administrator or member.guild_permissions.manage_guild)
    )


def grantable(role, actor=None):
    if not role or not role.is_assignable() or role.is_default() or role.managed:
        return False
    perms = role.permissions
    if any(
        getattr(perms, k)
        for k in (
            "administrator",
            "manage_guild",
            "manage_roles",
            "manage_channels",
            "manage_messages",
            "manage_webhooks",
            "manage_threads",
            "ban_members",
            "kick_members",
            "moderate_members",
            "mention_everyone",
            "view_audit_log",
            "manage_events",
            "manage_expressions",
            "mute_members",
            "deafen_members",
            "move_members",
        )
    ):
        return False
    if actor and actor.id != actor.guild.owner_id:
        return actor.guild_permissions.manage_roles and role < actor.top_role
    return True


def can_post(channel):
    if not isinstance(channel, discord.TextChannel):
        return False
    p = channel.permissions_for(channel.guild.me)
    return p.view_channel and p.send_messages and p.attach_files


def private_log(channel):
    return (
        can_post(channel) and not channel.permissions_for(channel.guild.default_role).view_channel
    )
